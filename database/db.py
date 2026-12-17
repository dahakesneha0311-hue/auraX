
import sqlite3
import json


# DATABASE CONNECTION

def get_connection():
    connection = sqlite3.connect("database/aura.db")
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


# CONVERSATION HISTORY

def create_table():
    connection = get_connection()

    connection.execute("""
        CREATE TABLE IF NOT EXISTS conversations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            role TEXT NOT NULL,
            message TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    connection.commit()
    connection.close()


def save_message(role, message, session_id=None):
    connection = get_connection()
    connection.execute(
        "INSERT INTO conversations (role, message, session_id) VALUES (?, ?, ?)",
        (role, message, session_id)
    )
    connection.commit()
    connection.close()


def get_history(session_id=None, limit=20):
    connection = get_connection()

    if session_id is not None:
        if limit is None:
            messages = connection.execute(
                "SELECT role, message FROM conversations WHERE session_id = ? ORDER BY id ASC",
                (session_id,)
            ).fetchall()
        else:
            messages = connection.execute(
                "SELECT role, message FROM conversations WHERE session_id = ? ORDER BY id DESC LIMIT ?",
                (session_id, limit)
            ).fetchall()
            messages = list(reversed(messages))
    else:
        if limit is None:
            messages = connection.execute(
                "SELECT role, message FROM conversations ORDER BY id ASC"
            ).fetchall()
        else:
            messages = connection.execute(
                "SELECT role, message FROM conversations ORDER BY id DESC LIMIT ?",
                (limit,)
            ).fetchall()
            messages = list(reversed(messages))

    connection.close()
    return messages
def clear_history():
    connection = get_connection()
    connection.execute("DELETE FROM conversations")
    connection.commit()
    connection.close()

# TASK MANAGEMENT

def create_tasks_table():
    connection = get_connection()

    connection.execute("""
        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            task TEXT NOT NULL,
            due_date TEXT,
            status TEXT DEFAULT 'Pending',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    connection.commit()
    connection.close()


def add_task(task, due_date=None):
    connection = get_connection()

    connection.execute(
        "INSERT INTO tasks (task, due_date) VALUES (?, ?)",
        (task, due_date)
    )

    connection.commit()
    connection.close()


def get_tasks():
    connection = get_connection()

    tasks = connection.execute(
        "SELECT * FROM tasks ORDER BY id DESC"
    ).fetchall()

    connection.close()

    return [dict(task) for task in tasks]


def complete_task(task_id):
    connection = get_connection()

    connection.execute(
        "UPDATE tasks SET status = 'Completed' WHERE id = ?",
        (task_id,)
    )

    connection.commit()
    connection.close()


def delete_task(task_id):
    connection = get_connection()

    connection.execute(
        "DELETE FROM tasks WHERE id = ?",
        (task_id,)
    )

    connection.commit()
    connection.close()


# LONG-TERM MEMORY

def create_memories_table():
    connection = get_connection()

    connection.execute("""
        CREATE TABLE IF NOT EXISTS memories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            memory TEXT NOT NULL UNIQUE,
            category TEXT DEFAULT 'General',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    connection.commit()
    connection.close()


def save_memory(memory, category="General"):
    connection = get_connection()

    connection.execute(
        """
        INSERT OR IGNORE INTO memories (memory, category)
        VALUES (?, ?)
        """,
        (memory, category)
    )

    connection.commit()
    connection.close()


def get_memories():
    connection = get_connection()

    memories = connection.execute(
        "SELECT * FROM memories ORDER BY id DESC"
    ).fetchall()

    connection.close()

    return [dict(memory) for memory in memories]


def delete_memory(memory_id):
    connection = get_connection()

    connection.execute(
        "DELETE FROM memories WHERE id = ?",
        (memory_id,)
    )

    connection.commit()
    connection.close()


# AGENTIC AI - DATABASE TABLES

def create_agent_tables():
    connection = get_connection()

    connection.execute("""
        CREATE TABLE IF NOT EXISTS agent_runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            goal TEXT NOT NULL,
            status TEXT DEFAULT 'Running',
            final_result TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    connection.execute("""
        CREATE TABLE IF NOT EXISTS agent_steps (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            run_id INTEGER NOT NULL,
            step_number INTEGER NOT NULL,
            tool_name TEXT NOT NULL,
            arguments TEXT,
            status TEXT DEFAULT 'Pending',
            result TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (run_id)
                REFERENCES agent_runs(id)
                ON DELETE CASCADE
        )
    """)

    connection.commit()
    connection.close()


# CREATE A NEW AGENT RUN

def create_agent_run(goal):
    connection = get_connection()

    cursor = connection.execute(
        """
        INSERT INTO agent_runs (goal, status)
        VALUES (?, 'Running')
        """,
        (goal,)
    )

    run_id = cursor.lastrowid

    connection.commit()
    connection.close()

    return run_id


# SAVE AN AGENT STEP

def add_agent_step(run_id, step_number, tool_name, arguments):
    connection = get_connection()

    cursor = connection.execute(
        """
        INSERT INTO agent_steps (
            run_id,
            step_number,
            tool_name,
            arguments,
            status
        )
        VALUES (?, ?, ?, ?, 'Running')
        """,
        (
            run_id,
            step_number,
            tool_name,
            json.dumps(arguments)
        )
    )

    step_id = cursor.lastrowid

    connection.commit()
    connection.close()

    return step_id


# UPDATE AN AGENT STEP

def update_agent_step(step_id, status, result):
    connection = get_connection()

    connection.execute(
        """
        UPDATE agent_steps
        SET status = ?, result = ?
        WHERE id = ?
        """,
        (status, str(result), step_id)
    )

    connection.commit()
    connection.close()


# UPDATE AN AGENT RUN

def update_agent_run(run_id, status, final_result=None):
    connection = get_connection()

    connection.execute(
        """
        UPDATE agent_runs
        SET status = ?, final_result = ?
        WHERE id = ?
        """,
        (status, final_result, run_id)
    )

    connection.commit()
    connection.close()


# GET ALL AGENT RUNS

def get_agent_runs():
    connection = get_connection()

    runs = connection.execute(
        """
        SELECT *
        FROM agent_runs
        ORDER BY id DESC
        """
    ).fetchall()

    connection.close()

    return [dict(run) for run in runs]


# GET STEPS FOR ONE AGENT RUN

def get_agent_steps(run_id):
    connection = get_connection()

    steps = connection.execute(
        """
        SELECT *
        FROM agent_steps
        WHERE run_id = ?
        ORDER BY step_number ASC
        """,
        (run_id,)
    ).fetchall()

    connection.close()

    result = []

    for step in steps:
        step_data = dict(step)

        if step_data["arguments"]:
            step_data["arguments"] = json.loads(
                step_data["arguments"]
            )

        result.append(step_data)

    return result
# CHAT SESSIONS (GEMINI / CHATGPT STYLE)

def create_chat_sessions_table():
    connection = get_connection()

    connection.execute("""
        CREATE TABLE IF NOT EXISTS chat_sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT DEFAULT 'New Chat',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    # Safely add session_id column to existing conversations table
    columns = [
        row["name"]
        for row in connection.execute("PRAGMA table_info(conversations)").fetchall()
    ]
    if "session_id" not in columns:
        connection.execute("ALTER TABLE conversations ADD COLUMN session_id INTEGER")

    connection.commit()
    connection.close()


def create_chat_session(title="New Chat"):
    connection = get_connection()
    cursor = connection.execute(
        "INSERT INTO chat_sessions (title) VALUES (?)",
        (title[:40],)
    )
    session_id = cursor.lastrowid
    connection.commit()
    connection.close()
    return session_id


def get_chat_sessions():
    connection = get_connection()
    rows = connection.execute(
        "SELECT id, title, created_at FROM chat_sessions ORDER BY id DESC"
    ).fetchall()
    connection.close()
    return [dict(row) for row in rows]


def update_chat_session_title(session_id, title):
    connection = get_connection()
    connection.execute(
        "UPDATE chat_sessions SET title = ? WHERE id = ?",
        (title[:40], session_id)
    )
    connection.commit()
    connection.close()


def delete_chat_session(session_id):
    connection = get_connection()
    connection.execute("DELETE FROM conversations WHERE session_id = ?", (session_id,))
    connection.execute("DELETE FROM chat_sessions WHERE id = ?", (session_id,))
    connection.commit()
    connection.close()