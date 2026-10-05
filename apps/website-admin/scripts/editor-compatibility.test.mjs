import assert from 'node:assert/strict';
import { test } from 'node:test';

import { liftListItem, wrapInList } from '@tiptap/pm/schema-list';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { getSchema } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';

// Use the installed editor's real schema and commands: mixed model versions
// can compile successfully, then throw when a list command creates a Fragment.
const schema = getSchema([StarterKit.configure({ link: false })]);

for (const listType of ['bulletList', 'orderedList']) {
  test(`${listType} wraps and unwraps accented announcement content`, () => {
    const doc = schema.nodeFromJSON({
      content: [
        {
          content: [
            { marks: [{ type: 'bold' }], text: 'Bonjour Émilie', type: 'text' },
          ],
          type: 'paragraph',
        },
        { content: [{ text: 'À bientôt', type: 'text' }], type: 'paragraph' },
      ],
      type: 'doc',
    });
    let state = EditorState.create({
      doc,
      selection: TextSelection.create(doc, 1, doc.content.size - 1),
    });
    const dispatch = (transaction) => {
      state = state.apply(transaction);
    };

    assert.equal(wrapInList(schema.nodes[listType])(state, dispatch), true);
    assert.equal(state.doc.firstChild.type.name, listType);
    assert.equal(state.doc.firstChild.childCount, 2);
    assert.equal(
      state.doc.firstChild.firstChild.firstChild.firstChild.marks[0].type.name,
      'bold'
    );
    assert.equal(state.doc.textContent, 'Bonjour ÉmilieÀ bientôt');

    assert.equal(liftListItem(schema.nodes.listItem)(state, dispatch), true);
    assert.deepEqual(state.doc.toJSON(), doc.toJSON());
  });
}
