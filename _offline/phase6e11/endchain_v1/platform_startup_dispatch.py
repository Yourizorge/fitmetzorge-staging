"""Optional observer for the existing prepaid platform.04, not authority.

No subprocess/network/database implementation is provided. The integration point
is inside install_platform's existing monitor callback for cli-db. This does not
make that callback admissible, close inner SQL, or prove a source/binary mapping.
"""
import ast
import hashlib
from pathlib import Path

RUNNER = '_offline/phase6e11/ci41/runner.py'
RUNNER_SHA = '18f8efaa9dfc91be59926a40c805499cacce73f5717975b0756a52720839dc45'
ARCHIVE_SHA = '69c05f85b9e47ee706d30f1a6ca8a526b4e337bfd12c7ef1ef522d24e7280d24'


class StartupEvidenceError(RuntimeError):
    pass


def require(value, reason):
    if not value:
        raise StartupEvidenceError(reason)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def source_contract(root):
    root = Path(root).resolve(strict=True)
    path = root / RUNNER
    require(not path.is_symlink() and path.resolve(strict=True).is_relative_to(root), 'startup_source_path')
    raw = path.read_bytes()
    require(sha(raw.replace(b'\r\n', b'\n')) == RUNNER_SHA, 'startup_source_changed')
    tree = ast.parse(raw)
    gate = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == 'Gate')
    install = next(n for n in gate.body if isinstance(n, ast.FunctionDef) and n.name == 'install')
    calls = [n for n in ast.walk(install) if isinstance(n, ast.Call)
             and isinstance(n.func, ast.Attribute) and isinstance(n.func.value, ast.Name)
             and n.func.value.id == 'self' and n.func.attr == 'cli'
             and n.args and isinstance(n.args[0], ast.Constant) and n.args[0].value == 'db']
    require(len(calls) == 1, 'startup_call_count')
    call = calls[0]
    require([ast.literal_eval(n) for n in call.args] == ['db', 'start']
            and [(n.arg, ast.literal_eval(n.value)) for n in call.keywords] == [('timeout', 600)],
            'startup_call_shape')
    return {'source_path': RUNNER, 'source_raw_sha256': sha(raw), 'source_lf_sha256': RUNNER_SHA,
            'source_line': call.lineno, 'argv_template': ['<binary>', '--workdir', '<work>', 'db', 'start'],
            'timeout_seconds': 600, 'archive_sha256': ARCHIVE_SHA,
            'outer_invocations': 1, 'inner_sql_commands': None, 'inner_dispatches': None,
            'bound_complete': False, 'full_chain_admission': False}


class StartupObserver:
    """One attempt, same source-defined timeout; no retries/refunds/SQL totals.

    journal is the existing fsynced _Journal; call is the existing command, after
    root precharge AND monitor intent. This object creates no root authorization.
    An intent write failure consumes this observer and prevents its callback.
    """
    def __init__(self, source_root, journal):
        self.contract = source_contract(source_root)
        self.journal = journal
        self.attempted = False

    def dispatch(self, gate, args, call, *, sql=None, timeout=600, check=True):
        require(not self.attempted, 'startup_already_attempted')
        require(args == [str(gate.binary), '--workdir', str(gate.work), 'db', 'start']
                and sql is None and type(timeout) is int and timeout == 600 and check is True,
                'startup_dispatch_shape')
        self.attempted = True
        self.journal.append({'event': 'startup_exact_dispatch', 'operation': 'platform.04',
            'covered_by': 'case.platform.install', 'source': self.contract,
            'outcome': 'unknown_consumed', 'inner_sql_commands': None})
        try:
            result = call()
            require(type(getattr(result, 'returncode', None)) is int, 'startup_exit_missing')
        except BaseException as primary:
            try:
                self.journal.append({'event': 'startup_result_unknown', 'operation': 'platform.04',
                    'inner_sql_commands': None, 'outcome': 'unknown_consumed'})
            except BaseException:
                primary.add_note('startup_secondary_journal_failure')
            raise
        # A returned exit is observation only; even exit zero confirms no inner SQL.
        self.journal.append({'event': 'startup_outer_exit', 'operation': 'platform.04',
            'exitcode': result.returncode, 'inner_sql_commands': None,
            'outcome': 'unknown_consumed', 'full_chain_admission': False})
        return result
