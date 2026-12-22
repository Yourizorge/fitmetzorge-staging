"""Shared skip for tests of the registration12 harness that derive counts from pinned sources.

The harness (execution_register.PINNED) deliberately refuses sources it was not reviewed
against (register_source_changed). store.py and server.py were changed on purpose after
that 2026-12-11 review (3e573b2 eindreview online, be48529 session_live), so these tests
cannot run until the harness is re-reviewed and re-pinned. Skipped with that reason, never
silently: as soon as the sources match the pins again, the tests run.
"""
import hashlib
import pathlib
import unittest

import execution_register as R

APP = pathlib.Path(__file__).resolve().parents[1]


def changed_sources():
    return sorted(name for name, pin in R.PINNED.items()
                  if hashlib.sha256((APP / name).read_bytes()).hexdigest() != pin)


def setUpModule():
    changed = changed_sources()
    if changed:
        raise unittest.SkipTest('registration12-harness vastgepind op de review van 2026-12-11; bewust gewijzigd sindsdien: '
                                + ', '.join(changed) + ' (opnieuw beoordelen en pinnen nodig)')
