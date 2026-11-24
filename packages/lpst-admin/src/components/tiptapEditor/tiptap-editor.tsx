import { Dialog } from '@base-ui/react/dialog';
import { Link } from '@tiptap/extension-link';
import { Placeholder } from '@tiptap/extension-placeholder';
import { useEditor, EditorContent } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';
import { Button } from 'lpst-ui/components/button';
import { Input } from 'lpst-ui/components/input';
import { Label } from 'lpst-ui/components/label';
import {
  Bold,
  Italic,
  Strikethrough,
  ListOrdered,
  List,
  Link2,
  Undo2,
  Redo2,
} from 'lucide-react';
import type { FC } from 'react';
import { useEffect, useId, useState } from 'react';

interface LPSTTiptapEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export const LPSTTiptapEditor: FC<LPSTTiptapEditorProps> = ({
  value,
  onChange,
  placeholder = 'Rédigez votre contenu ici...',
}) => {
  const linkInputId = useId();
  const [isLinkDialogOpen, setIsLinkDialogOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');

  const editor = useEditor({
    content: value,
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
        // StarterKit v3 bundles its own Link; disable it so the explicit
        // Link.configure below (openOnClick:false + tiptap-link class) is the
        // single link extension — avoids a duplicate-extension warning.
        link: false,
      }),
      Link.configure({
        HTMLAttributes: {
          class: 'tiptap-link',
        },
        openOnClick: false,
      }),
      Placeholder.configure({
        placeholder,
      }),
    ],
    immediatelyRender: false,
    onUpdate: ({ editor: updatedEditor }) => {
      onChange(updatedEditor.getHTML());
    },
  });

  // Update editor content when value prop changes externally
  useEffect(() => {
    if (editor && value !== editor.getHTML()) {
      editor.commands.setContent(value);
    }
  }, [editor, value]);

  if (!editor) {
    return null;
  }

  return (
    <div className="tiptap-editor">
      <div className="tiptap-toolbar">
        {/* Text formatting */}
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBold().run()}
          className={editor.isActive('bold') ? 'is-active' : ''}
          title="Gras"
        >
          <Bold className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleItalic().run()}
          className={editor.isActive('italic') ? 'is-active' : ''}
          title="Italique"
        >
          <Italic className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleStrike().run()}
          className={editor.isActive('strike') ? 'is-active' : ''}
          title="Barré"
        >
          <Strikethrough className="size-4" />
        </button>

        <div className="toolbar-divider" />

        {/* Headings */}
        <button
          type="button"
          onClick={() =>
            editor.chain().focus().toggleHeading({ level: 1 }).run()
          }
          className={
            editor.isActive('heading', { level: 1 }) ? 'is-active' : ''
          }
          title="Titre 1"
        >
          H1
        </button>
        <button
          type="button"
          onClick={() =>
            editor.chain().focus().toggleHeading({ level: 2 }).run()
          }
          className={
            editor.isActive('heading', { level: 2 }) ? 'is-active' : ''
          }
          title="Titre 2"
        >
          H2
        </button>
        <button
          type="button"
          onClick={() =>
            editor.chain().focus().toggleHeading({ level: 3 }).run()
          }
          className={
            editor.isActive('heading', { level: 3 }) ? 'is-active' : ''
          }
          title="Titre 3"
        >
          H3
        </button>

        <div className="toolbar-divider" />

        {/* Lists */}
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          className={editor.isActive('bulletList') ? 'is-active' : ''}
          title="Liste à puces"
        >
          <List className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          className={editor.isActive('orderedList') ? 'is-active' : ''}
          title="Liste numérotée"
        >
          <ListOrdered className="size-4" />
        </button>

        <div className="toolbar-divider" />

        {/* Link */}
        <Dialog.Root open={isLinkDialogOpen} onOpenChange={setIsLinkDialogOpen}>
          <Dialog.Trigger
            onClick={() => setLinkUrl(editor.getAttributes('link').href ?? '')}
            className={editor.isActive('link') ? 'is-active' : ''}
            title="Lien"
          >
            <Link2 className="size-4" />
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Backdrop className="fixed inset-0 z-[70] bg-black/50" />
            <Dialog.Popup className="fixed top-1/2 left-1/2 z-[71] w-[calc(100%_-_2.5rem)] max-w-md -translate-x-1/2 -translate-y-1/2 bg-white p-7 shadow-xl">
              <Dialog.Title className="text-foreground font-serif text-2xl italic">
                Modifier le lien
              </Dialog.Title>
              <Dialog.Description className="font-barlow text-foreground/70 mt-3 text-sm">
                Laissez l’adresse vide pour supprimer le lien.
              </Dialog.Description>
              <form
                className="mt-5 flex flex-col gap-3"
                onSubmit={(event) => {
                  event.preventDefault();

                  if (linkUrl === '') {
                    editor
                      .chain()
                      .focus()
                      .extendMarkRange('link')
                      .unsetLink()
                      .run();
                  } else {
                    editor
                      .chain()
                      .focus()
                      .extendMarkRange('link')
                      .setLink({ href: linkUrl })
                      .run();
                  }

                  setIsLinkDialogOpen(false);
                }}
              >
                <Label htmlFor={linkInputId}>URL du lien</Label>
                <Input
                  id={linkInputId}
                  inputMode="url"
                  value={linkUrl}
                  onChange={(event) => setLinkUrl(event.target.value)}
                />
                <div className="mt-3 flex justify-end gap-3">
                  <Dialog.Close render={<Button variant="outline" />}>
                    Annuler
                  </Dialog.Close>
                  <Button type="submit">Appliquer</Button>
                </div>
              </form>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>

        <div className="toolbar-divider" />

        {/* Undo/Redo */}
        <button
          type="button"
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
          title="Annuler"
        >
          <Undo2 className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
          title="Rétablir"
        >
          <Redo2 className="size-4" />
        </button>
      </div>

      <div className="tiptap-content">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
};

export default LPSTTiptapEditor;
