const ATTRS = new Set(['placeholder', 'aria-label', 'title', 'alt', 'label', 'hint', 'text', 'message', 'confirmLabel', 'sub']);
const PROPS = new Set(['label', 'title', 'text', 'hint', 'message', 'confirmLabel', 'placeholder', 'reason']);
const hasWords = (s) => /[A-Za-z]{2,}/.test(s);

module.exports = function i18nPlugin({ types: t }) {
  const call = (s) => t.callExpression(t.identifier('__t'), [t.stringLiteral(s)]);
  const FILES = /src[\\/](screens|components)[\\/]|src[\\/]App\.jsx$|src[\\/]lib[\\/]dates\.js$/;
  return {
    name: 'tiktik-i18n',
    pre(file) {
      this.active = FILES.test(file.opts.filename || '');
    },
    visitor: {
      JSXText(path) {
        if (!this.active) return;
        const raw = path.node.value;
        if (!hasWords(raw)) return;
        const text = raw.trim().replace(/\s+/g, ' ');
        const lead = raw.match(/^\s*/)[0];
        const trail = raw.match(/\s*$/)[0];
        const nodes = [];
        if (lead && !lead.includes('\n')) nodes.push(t.jsxText(' '));
        nodes.push(t.jsxExpressionContainer(call(text)));
        if (trail && !trail.includes('\n')) nodes.push(t.jsxText(' '));
        path.replaceWithMultiple(nodes);
      },
      JSXAttribute(path) {
        if (!this.active) return;
        const name = path.node.name.name;
        const v = path.node.value;
        if (!ATTRS.has(name) || !v || v.type !== 'StringLiteral' || !hasWords(v.value)) return;
        path.node.value = t.jsxExpressionContainer(call(v.value));
      },
      ObjectProperty(path) {
        if (!this.active) return;
        const k = path.node.key;
        const key = k.type === 'Identifier' ? k.name : k.type === 'StringLiteral' ? k.value : null;
        const v = path.node.value;
        if (!PROPS.has(key) || v.type !== 'StringLiteral' || !hasWords(v.value)) return;
        path.node.value = call(v.value);
      },
      CallExpression(path) {
        if (!this.active) return;
        const c = path.node.callee;
        const name = c.type === 'Identifier' ? c.name : null;
        if (!['toast', 'show'].includes(name)) return;
        const a = path.node.arguments[0];
        if (a && a.type === 'StringLiteral' && hasWords(a.value)) path.node.arguments[0] = call(a.value);
      },
      StringLiteral(path) {
        if (!this.active) return;
        const v = path.node.value;
        if (!hasWords(v) || !(/\s/.test(v.trim()) || /^[A-Z]/.test(v))) return;
        const p = path.parent;
        if (p.type === 'ImportDeclaration' || p.type === 'ExportNamedDeclaration' || p.type === 'ExportAllDeclaration') return;
        if (p.type === 'JSXAttribute' || p.type === 'BinaryExpression' || p.type === 'SwitchCase' || p.type === 'Directive') return;
        if ((p.type === 'ObjectProperty' || p.type === 'ObjectMethod') && p.key === path.node) return;
        if (p.type === 'MemberExpression' && p.property === path.node) return;
        if (p.type === 'CallExpression' && p.callee.type === 'Identifier' && ['__t', '__tt', 'require'].includes(p.callee.name)) return;
        path.replaceWith(call(v));
        path.skip();
      },
      TemplateLiteral(path) {
        if (!this.active) return;
        if (path.parent.type === 'TaggedTemplateExpression') return;
        const quasis = path.node.quasis.map((q) => q.value.cooked);
        if (!quasis.some(hasWords)) return;
        const parentAttr = path.findParent((p) => p.isJSXAttribute());
        if (parentAttr && ['className', 'key', 'href', 'style', 'd', 'transform', 'viewBox', 'id', 'src'].includes(parentAttr.node.name.name)) return;
        const key = quasis.reduce((acc, q, i) => acc + q + (i < path.node.expressions.length ? `{${i}}` : ''), '');
        path.replaceWith(t.callExpression(t.identifier('__tt'), [t.stringLiteral(key), t.arrayExpression(path.node.expressions)]));
        path.skip();
      },
    },
  };
};
