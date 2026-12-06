import assert from 'assert';
import { getDocUri } from '../../path';
import { getDiagnosticsAndTimeout, testNoDiagnostics } from '../../../diagnosticHelper';
import { showFile } from '../../../editorHelper';

describe('Public component props in the extension', () => {
  it('accepts a module-local interface and rejects a wrong field', async () => {
    await testNoDiagnostics(getDocUri('diagnostics/propTypeValidation/TypedParentRight.vue'));
    const wrong = getDocUri('diagnostics/propTypeValidation/TypedParentWrong.vue');
    await showFile(wrong);
    const diagnostics = await getDiagnosticsAndTimeout(wrong);
    const error = diagnostics.find(d => d.code === 2322 && d.range.start.line === 1);
    assert.ok(error, JSON.stringify(diagnostics));
    assert.ok(Number.isFinite(error.range.start.character) && Number.isFinite(error.range.end.character));
    assert.ok(
      diagnostics.every(d => d.code !== 2304),
      'The child module interface must remain in scope'
    );
  });
});
