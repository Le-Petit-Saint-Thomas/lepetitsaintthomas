import type { CreateRule } from '@oxlint/plugins';

const rule: CreateRule = {
  create: (context) => ({
    SwitchStatement: (node) => {
      context.report({
        message:
          "Dispatch with the union's own matcher, a handler record or `Match` instead of `switch` (dispatch-unions-exhaustively).",
        node,
      });
    },
  }),
  meta: {
    docs: {
      description:
        'Dispatch on a case with a matcher, never `switch` (dispatch-unions-exhaustively).',
      url: 'https://github.com/devinjameson/effect-traits/blob/main/oxlint/effect/dispatch-unions-exhaustively.md',
    },
    type: 'suggestion',
  },
};

export default rule;
