"""EXPLAIN command-tag adapter; ordinary row streams retain the original checks."""
import time
from guard import Stop


class Native:
    def __init__(self, db):
        self.db = db
        self.terminal_count = None

    def query(self, sql, timeout=8):
        if not sql.startswith('explain ('):
            result = self.db.query(sql, timeout)
            self.terminal_count = self.db.terminal_count
            return result
        # PostgreSQL's EXPLAIN tag has no PQcmdTuples count. Require exactly one
        # terminal PGRES_TUPLES_OK and complete single-row delivery instead.
        lib, conn = self.db.lib, self.db.conn
        self.db.queries += 1
        self.terminal_count = None
        if lib.PQsendQuery(conn, sql.encode()) != 1 or lib.PQsetSingleRowMode(conn) != 1:
            raise Stop('explain_send')
        rows, terminal = [], False
        start = time.monotonic()
        while True:
            while lib.PQisBusy(conn):
                if time.monotonic()-start > timeout:
                    self.db.close();raise Stop('explain_timeout')
                if lib.PQconsumeInput(conn) != 1:
                    raise Stop('explain_transport')
                time.sleep(0.001)
            result = lib.PQgetResult(conn)
            if not result:
                break
            try:
                status = lib.PQresultStatus(result)
                if status == 9:
                    if terminal or lib.PQntuples(result) != 1 or lib.PQnfields(result) != 1:
                        raise Stop('explain_row_shape')
                    if lib.PQgetisnull(result,0,0):raise Stop('explain_null')
                    rows.append([lib.PQgetvalue(result,0,0).decode()])
                    if len(rows)>500:raise Stop('explain_plan_budget')
                elif status == 2:
                    if terminal or lib.PQcmdTuples(result) not in (b'',b'0'):
                        raise Stop('explain_terminal')
                    terminal = True
                else:
                    code = lib.PQresultErrorField(result,ord('C'))
                    raise Stop('explain_sqlstate_'+(code.decode() if code else 'unknown'))
            finally:lib.PQclear(result)
        if not terminal or not rows:raise Stop('explain_incomplete')
        self.terminal_count = len(rows)
        return rows
