import assert from 'node:assert/strict';
import test from 'node:test';
import { hasPatchedRelease, splitAdvisories } from '../scripts/audit-gate.mjs';

const advisory = (severity, patched_versions) => ({
  module_name: 'pkg',
  severity,
  github_advisory_id: `GHSA-${severity}-${patched_versions ?? 'none'}`,
  patched_versions,
  findings: [{ version: '3.2.1' }],
});

test('a new advisory with a patched release blocks; one nothing fixes yet does not', () => {
  const fixable = advisory('high', '>=4.0.8');
  const unfixable = advisory('critical', '<0.0.0');
  assert.deepEqual(splitAdvisories([fixable, unfixable, advisory('moderate', '>=1.0.1')]), {
    blocking: [fixable],
    inherited: [],
    unpatched: [unfixable],
  });
});

test('an advisory the base already has is reported, not blocking', () => {
  const old = advisory('high', '>=4.1.0');
  const added = advisory('critical', '>=2.3.3');
  const other = { ...old, module_name: 'other' };
  assert.deepEqual(splitAdvisories([old, added, other], [old]), {
    blocking: [added, other],
    inherited: [old],
    unpatched: [],
  });
});

test('no patched release', () => {
  for (const patched_versions of [null, '', '  ', '<0.0.0'])
    assert.equal(hasPatchedRelease({ patched_versions }), false);
});

test('a copy in another major is new, a bump inside the major is not', () => {
  const old = advisory('high', '>=4.1.0');
  const bumped = { ...old, findings: [{ version: '3.2.2' }] };
  const second = { ...old, findings: [{ version: '3.2.1' }, { version: '2.8.0' }] };
  assert.deepEqual(splitAdvisories([bumped], [old]).inherited, [bumped]);
  assert.deepEqual(splitAdvisories([second], [old]).blocking, [second]);
});
