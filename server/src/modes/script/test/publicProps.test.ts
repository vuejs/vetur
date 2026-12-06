import assert from 'assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import ts from 'typescript';
import { getPublicProps, analyzeDefaultExportExpr, getDefaultExportNode } from '../componentInfo';
import { VueVersion } from '../../../utils/vueVersion';
import { convertChildComponentsInfoToSource } from '../../../services/typescriptService/preprocess';

suite('public component props', () => {
  let directory: string;
  setup(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vetur-public-props-'));
  });
  teardown(() => fs.rmSync(directory, { recursive: true, force: true }));

  function serviceFor(files: Record<string, string>) {
    for (const name of Object.keys(files)) {
      fs.writeFileSync(path.join(directory, name), files[name]);
    }
    return ts.createLanguageService({
      getCompilationSettings: () => ({
        strict: true,
        target: ts.ScriptTarget.ES2017,
        moduleResolution: ts.ModuleResolutionKind.NodeJs
      }),
      getScriptFileNames: () => Object.keys(files).map(name => path.join(directory, name)),
      getScriptVersion: () => '0',
      getScriptSnapshot: name => {
        const text = ts.sys.readFile(name);
        return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text);
      },
      getCurrentDirectory: () => directory,
      getDefaultLibFileName: options => ts.getDefaultLibFilePath(options),
      fileExists: ts.sys.fileExists,
      readFile: ts.sys.readFile,
      readDirectory: ts.sys.readDirectory
    });
  }

  function propsFor(source: string) {
    const service = serviceFor({ 'child.ts': source });
    const program = service.getProgram()!;
    const file = program.getSourceFile(path.join(directory, 'child.ts'))!;
    const node = file.statements.find(ts.isExportAssignment)!;
    const checker = program.getTypeChecker();
    const props = getPublicProps(ts, checker.getTypeAtLocation(node.expression), checker);
    service.dispose();
    return props;
  }

  test('reads required, optional and union props from a generic constructor', () => {
    const props = propsFor(`
      interface Props { title: string; count?: number; mode: 'a' | 'b' }
      interface Component<Props> { new(): { $props: Props } }
      declare const Child: Component<Props>;
      export default Child;
    `)!;
    assert.deepStrictEqual(
      props.map(p => [p.name, p.required]),
      [
        ['title', true],
        ['count', false],
        ['mode', true]
      ]
    );
    assert.strictEqual(props[0].typeString, 'string');
    assert.ok(props.every(p => p.fromPublicProps));
  });

  test('falls back for any, unknown, empty or missing public props', () => {
    for (const value of ['any', 'unknown', '{}']) {
      assert.strictEqual(
        propsFor(`declare const Child: new() => { $props: ${value} }; export default Child;`),
        undefined
      );
    }
    assert.strictEqual(propsFor('const Child = { props: { title: String } }; export default Child;'), undefined);
  });

  test('reads Vue 2 and Vue 3 fixture component types', () => {
    for (const fixture of ['interpolation', 'vue3']) {
      const vuePath = path
        .resolve(process.cwd(), 'node_modules', fixture === 'interpolation' ? 'vue-test-v2' : 'vue-test-v3')
        .replace(/\\/g, '/');
      const createComponent =
        fixture === 'interpolation'
          ? `import Vue from ${JSON.stringify(vuePath)}; const Child = Vue.extend`
          : `import { defineComponent } from ${JSON.stringify(vuePath)}; const Child = defineComponent`;
      const props = propsFor(
        `${createComponent}({ props: { title: { type: String, required: true }, count: Number } }); export default Child;`
      )!;
      assert.ok(props, fixture);
      const title = props.find(p => p.name === 'title')!;
      assert.strictEqual(title.typeString, 'string', fixture);
      assert.strictEqual(title.required, true, fixture);
    }
  });

  test('uses exported Vue constructor types while retaining options requiredness', () => {
    for (const fixture of ['interpolation', 'vue3']) {
      const vuePath = path
        .resolve(process.cwd(), 'node_modules', fixture === 'interpolation' ? 'vue-test-v2' : 'vue-test-v3')
        .replace(/\\/g, '/');
      const createComponent =
        fixture === 'interpolation'
          ? `import Vue from ${JSON.stringify(vuePath)}; export default Vue.extend`
          : `import { defineComponent } from ${JSON.stringify(vuePath)}; export default defineComponent`;
      const service = serviceFor({
        'child.ts': `${createComponent}({ props: { title: { type: String, required: true }, count: { type: Number, required: false } } });`
      });
      const program = service.getProgram()!;
      const file = program.getSourceFile(path.join(directory, 'child.ts'))!;
      const node = getDefaultExportNode(ts, file)!;
      const props = analyzeDefaultExportExpr(
        ts,
        node,
        program.getTypeChecker(),
        fixture === 'interpolation' ? VueVersion.V25 : VueVersion.V30
      ).componentInfo.props!;
      assert.ok(props.find(p => p.name === 'title')!.fromPublicProps, fixture);
      assert.strictEqual(props.find(p => p.name === 'title')!.required, true, fixture);
      assert.strictEqual(props.find(p => p.name === 'count')!.required, false, fixture);
      service.dispose();
    }
  });

  test('preserves module-scoped interfaces in generated template validation', () => {
    const props = propsFor(`
      interface Local { code: number }
      interface Props { user: Local; itemCount?: number }
      declare const Child: new() => { $props: Props };
      export default Child;
    `)!;
    const definition = { path: path.join(directory, 'child'), start: 0, end: 0 };
    const generated = convertChildComponentsInfoToSource([
      { name: 'child', global: false, definition, info: { componentInfo: { props } } }
    ]);
    assert.ok(generated.includes('InstanceType<typeof import('));
    assert.ok(generated.includes("['$props']"));
    assert.ok(generated.includes("'item-count'?:"));
    const base = 'interface __vlsComponentData<T, TH> { props: any; on: any; directives: any[] }\n';
    const service = serviceFor({
      'child.ts': fs.readFileSync(path.join(directory, 'child.ts'), 'utf8'),
      'template.ts':
        base +
        generated +
        `
        const good: __vlsComponentData__child<{}, {}>['props'] = { user: { code: 1 } };
        const bad: __vlsComponentData__child<{}, {}>['props'] = { user: { code: 'wrong' } };
      `
    });
    const diagnostics = service.getSemanticDiagnostics(path.join(directory, 'template.ts'));
    assert.deepStrictEqual(
      diagnostics.map(d => d.code),
      [2322]
    );
    assert.ok(
      ts
        .flattenDiagnosticMessageText(diagnostics[0].messageText, '\n')
        .includes("Type 'string' is not assignable to type 'number'")
    );
    service.dispose();
  });

  test('validates module-scoped props through real Vue 2 and Vue 3 constructors', () => {
    for (const fixture of ['interpolation', 'vue3']) {
      const vuePath = path
        .resolve(process.cwd(), 'node_modules', fixture === 'interpolation' ? 'vue-test-v2' : 'vue-test-v3')
        .replace(/\\/g, '/');
      const factory = fixture === 'interpolation' ? 'Vue.extend' : 'defineComponent';
      const imports = fixture === 'interpolation' ? 'Vue, { PropType }' : '{ defineComponent, PropType }';
      const child = `import ${imports} from ${JSON.stringify(vuePath)};
        interface Local { code: number }
        export default ${factory}({ props: { person: { type: Object as PropType<Local>, required: true } } });`;
      const service = serviceFor({ 'child.ts': child });
      const program = service.getProgram()!;
      const file = program.getSourceFile(path.join(directory, 'child.ts'))!;
      const info = analyzeDefaultExportExpr(
        ts,
        getDefaultExportNode(ts, file)!,
        program.getTypeChecker(),
        fixture === 'interpolation' ? VueVersion.V25 : VueVersion.V30
      );
      const generated = convertChildComponentsInfoToSource([
        {
          name: 'child',
          global: false,
          info,
          definition: { path: path.join(directory, 'child'), start: 0, end: 0 }
        }
      ]);
      service.dispose();
      const validation = serviceFor({
        'child.ts': child,
        'template.ts':
          'interface __vlsComponentData<T, TH> { props: any; on: any; directives: any[] }\n' +
          generated +
          `
          const good: __vlsComponentData__child<{}, {}>['props'] = { person: { code: 1 } };
          const bad: __vlsComponentData__child<{}, {}>['props'] = { person: { code: 'wrong' } };
        `
      });
      assert.deepStrictEqual(
        validation.getSemanticDiagnostics(path.join(directory, 'template.ts')).map(d => d.code),
        [2322],
        fixture
      );
      validation.dispose();
    }
  });
});
