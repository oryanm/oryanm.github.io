// A Shiki transformer: puts each highlighted code block in a frame with a tab that names its language.

type Node = { type: string; tagName?: string; properties?: Record<string, unknown>; children?: Node[]; value?: string };

const element = (tagName: string, className: string, children: Node[]): Node => ({ type: 'element', tagName, properties: { class: className }, children });

export const codeFrame = {
  name: 'code-frame',
  root(this: { options: { lang: string } }, root: { children: unknown[] }): void {
    const pre = root.children[0] as Node | undefined;
    if (pre?.tagName !== 'pre') return;
    const language = this.options.lang === 'plaintext' ? 'text' : this.options.lang;
    const tab = element('span', 'code-tab', [{ type: 'text', value: language }]);
    root.children = [element('figure', 'code', [element('div', 'code-head', [tab]), pre])];
  },
};
