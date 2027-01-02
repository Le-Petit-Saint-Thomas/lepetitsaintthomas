import type { Html } from 'effect/ui/html';

import { formatFrenchDateTime } from '../domain/models.ts';
import type { Announcement } from '../domain/models.ts';
import {
  AdminButton,
  AdminIcon,
  AdminPageFrame,
  AdminSpinner,
  AdminSwitch,
} from '../ui/Primitives.ts';

export type AnnouncementFormatSnippet =
  | 'bold'
  | 'italic'
  | 'h2'
  | 'h3'
  | 'paragraph'
  | 'bulletList'
  | 'orderedList'
  | 'link';

export const FORMAT_SNIPPETS: Readonly<
  Record<AnnouncementFormatSnippet, string>
> = {
  bold: '<strong>texte en gras</strong>',
  bulletList: '<ul>\n  <li>Élément 1</li>\n  <li>Élément 2</li>\n</ul>',
  h2: '<h2>Sous-titre</h2>',
  h3: '<h3>Section</h3>',
  italic: '<em>texte en italique</em>',
  link: '<a href="https://lepetitsaintthomas.com">En savoir plus</a>',
  orderedList: '<ol>\n  <li>Étape 1</li>\n  <li>Étape 2</li>\n</ol>',
  paragraph: '<p>Votre texte ici…</p>',
};

const TOOLBAR_ITEMS: readonly {
  readonly id: AnnouncementFormatSnippet;
  readonly label: string;
}[] = [
  { id: 'bold', label: 'Gras' },
  { id: 'italic', label: 'Italique' },
  { id: 'h2', label: 'Titre 2' },
  { id: 'h3', label: 'Titre 3' },
  { id: 'paragraph', label: 'Paragraphe' },
  { id: 'bulletList', label: 'Liste à puces' },
  { id: 'orderedList', label: 'Liste numérotée' },
  { id: 'link', label: 'Lien' },
];

export interface PreviewInlineNode {
  readonly href?: string;
  readonly kind: 'text' | 'strong' | 'em' | 'link';
  readonly text: string;
}

export interface PreviewBlock {
  readonly items?: readonly (readonly PreviewInlineNode[])[];
  readonly kind: 'h2' | 'h3' | 'p' | 'ul' | 'ol';
  readonly nodes: readonly PreviewInlineNode[];
}

const SAFE_PREVIEW_PROTOCOLS: ReadonlySet<string> = new Set([
  'http:',
  'https:',
  'mailto:',
  'tel:',
]);

const BLOCK_TAG_REGEX =
  /<(?<tag>h2|h3|p|ul|ol)\b[^>]*>(?<inner>[\s\S]*?)<\/\k<tag>>/giu;

const INLINE_TAG_REGEX =
  /<(?:(?<tag>strong|b|em|i)\b[^>]*>(?<inner>[\s\S]*?)<\/\k<tag>>|a\b(?<linkAttrs>[^>]*)>(?<linkInner>[\s\S]*?)<\/a>)/giu;

const HREF_ATTR_REGEX = /\bhref\s*=\s*(?:"(?<dq>[^"]*)"|'(?<sq>[^']*)')/iu;

const NAMED_HTML_ENTITIES = new Map<string, string>([
  ['amp', '&'],
  ['apos', "'"],
  ['gt', '>'],
  ['lt', '<'],
  ['nbsp', '\u00A0'],
  ['quot', '"'],
]);

const HTML_ENTITY_REGEX = /&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/giu;

const decodeHtmlEntities = (raw: string): string =>
  raw.replaceAll(
    HTML_ENTITY_REGEX,
    (
      match: string,
      dec: string | undefined,
      hex: string | undefined,
      named: string | undefined
    ): string => {
      if (named !== undefined) {
        return NAMED_HTML_ENTITIES.get(named.toLowerCase()) ?? match;
      }

      let codePoint = Number.NaN;

      if (dec !== undefined) {
        codePoint = Number.parseInt(dec, 10);
      } else if (hex !== undefined) {
        codePoint = Number.parseInt(hex, 16);
      }

      if (
        !Number.isInteger(codePoint) ||
        codePoint <= 0 ||
        codePoint > 0x10_ff_ff ||
        (codePoint >= 0xd8_00 && codePoint <= 0xdf_ff)
      ) {
        return match;
      }

      return String.fromCodePoint(codePoint);
    }
  );

const stripTags = (raw: string): string =>
  decodeHtmlEntities(
    raw.replaceAll(/<[^>]+>/gu, ' ').replaceAll(/\s+/gu, ' ')
  ).trim();

const normalizeInlineText = (raw: string): string =>
  decodeHtmlEntities(raw.replaceAll(/<[^>]+>/gu, ' ').replaceAll(/\s+/gu, ' '));

const extractHref = (attrs: string): string | undefined => {
  const match = HREF_ATTR_REGEX.exec(attrs);
  const raw = match?.groups?.['dq'] ?? match?.groups?.['sq'];

  return raw === undefined ? undefined : decodeHtmlEntities(raw);
};

const sanitizePreviewHref = (raw: string): string | undefined => {
  const trimmed = raw.trim();

  if (trimmed.length === 0) {
    return undefined;
  }

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  if (!URL.canParse(trimmed)) {
    return undefined;
  }

  const parsed = new URL(trimmed);

  return SAFE_PREVIEW_PROTOCOLS.has(parsed.protocol) ? trimmed : undefined;
};

const parseInlineNodes = (raw: string): readonly PreviewInlineNode[] => {
  const nodes: PreviewInlineNode[] = [];
  let cursor = 0;

  const pushPlain = (slice: string): void => {
    const normalized = normalizeInlineText(slice);

    if (normalized.length === 0) {
      return;
    }

    const text = nodes.length === 0 ? normalized.trimStart() : normalized;

    if (text.length === 0) {
      return;
    }

    const previous = nodes.at(-1);

    if (previous?.kind === 'text') {
      const merged = `${previous.text}${text}`.replaceAll(
        /[ \t\r\n\f\v]+/gu,
        ' '
      );

      nodes[nodes.length - 1] = { kind: 'text', text: merged };
    } else {
      nodes.push({ kind: 'text', text });
    }
  };

  for (const match of raw.matchAll(INLINE_TAG_REGEX)) {
    const matchIndex = match.index;

    if (matchIndex > cursor) {
      pushPlain(raw.slice(cursor, matchIndex));
    }

    cursor = matchIndex + match[0].length;

    const inlineTag = match.groups?.['tag']?.toLowerCase();

    if (inlineTag !== undefined) {
      const text = stripTags(match.groups?.['inner'] ?? '');

      if (text.length > 0) {
        nodes.push({
          kind: inlineTag === 'strong' || inlineTag === 'b' ? 'strong' : 'em',
          text,
        });
      }
    } else {
      const text = stripTags(match.groups?.['linkInner'] ?? '');

      if (text.length > 0) {
        const rawHref = extractHref(match.groups?.['linkAttrs'] ?? '');
        const safeHref =
          rawHref === undefined ? undefined : sanitizePreviewHref(rawHref);

        if (safeHref !== undefined) {
          nodes.push({ href: safeHref, kind: 'link', text });
        } else {
          pushPlain(text);
        }
      }
    }
  }

  if (cursor < raw.length) {
    pushPlain(raw.slice(cursor));
  }

  const last = nodes.at(-1);

  if (last?.kind === 'text') {
    const trimmedEnd = last.text.trimEnd();

    if (trimmedEnd.length === 0) {
      nodes.pop();
    } else if (trimmedEnd !== last.text) {
      nodes[nodes.length - 1] = { kind: 'text', text: trimmedEnd };
    }
  }

  return nodes;
};

const pushLooseSegment = (blocks: PreviewBlock[], segment: string): void => {
  const nodes = parseInlineNodes(segment);

  if (nodes.length > 0) {
    blocks.push({ kind: 'p', nodes });
  }
};

export const parsePreviewBlocks = (html: string): readonly PreviewBlock[] => {
  const trimmed = html.trim();

  if (trimmed.length === 0) {
    return [];
  }

  const blocks: PreviewBlock[] = [];
  let cursor = 0;

  for (const match of trimmed.matchAll(BLOCK_TAG_REGEX)) {
    const matchIndex = match.index;

    if (matchIndex > cursor) {
      pushLooseSegment(blocks, trimmed.slice(cursor, matchIndex));
    }

    cursor = matchIndex + match[0].length;

    const tag = (match.groups?.['tag'] ?? 'p').toLowerCase();
    const inner = match.groups?.['inner'] ?? '';

    if (tag === 'ul' || tag === 'ol') {
      const items = [
        ...inner.matchAll(/<li\b[^>]*>(?<liText>[\s\S]*?)<\/li>/giu),
      ].flatMap((liMatch) => {
        const itemNodes = parseInlineNodes(liMatch.groups?.['liText'] ?? '');

        return itemNodes.length > 0 ? [itemNodes] : [];
      });

      if (items.length > 0) {
        blocks.push({
          items,
          kind: tag === 'ol' ? 'ol' : 'ul',
          nodes: [],
        });
      }
    } else {
      const nodes = parseInlineNodes(inner);

      if (nodes.length > 0) {
        let kind: 'h2' | 'h3' | 'p' = 'p';

        if (tag === 'h2') {
          kind = 'h2';
        } else if (tag === 'h3') {
          kind = 'h3';
        }

        blocks.push({ kind, nodes });
      }
    }
  }

  if (cursor < trimmed.length) {
    pushLooseSegment(blocks, trimmed.slice(cursor));
  }

  return blocks;
};

const renderInlineNode = <M>(
  h: Html.H<M>,
  node: PreviewInlineNode,
  key: string
) => {
  if (node.kind === 'strong') {
    return h.strong.key(key).children(node.text);
  }

  if (node.kind === 'em') {
    return h.em.key(key).children(node.text);
  }

  if (node.kind === 'link' && node.href !== undefined) {
    return h.a
      .key(key)
      .attrs({
        href: node.href,
        rel: 'noopener noreferrer',
        target: '_blank',
      })
      .children(node.text);
  }

  return node.text;
};

const renderInlineNodes = <M>(
  h: Html.H<M>,
  nodes: readonly PreviewInlineNode[],
  keyPrefix: string
) =>
  nodes.map((node, index) =>
    renderInlineNode(h, node, `${keyPrefix}-${String(index)}`)
  );

const renderPreviewBlock = <M>(
  h: Html.H<M>,
  block: PreviewBlock,
  index: number
) => {
  const key = `preview-${String(index)}`;

  if (block.kind === 'h2') {
    return h.h2.key(key).children(renderInlineNodes(h, block.nodes, key));
  }

  if (block.kind === 'h3') {
    return h.h3.key(key).children(renderInlineNodes(h, block.nodes, key));
  }

  if (block.kind === 'ul') {
    return h.ul
      .key(key)
      .children(
        (block.items ?? []).map((item, liIndex) =>
          h.li
            .key(`${key}-${String(liIndex)}`)
            .children(renderInlineNodes(h, item, `${key}-${String(liIndex)}`))
        )
      );
  }

  if (block.kind === 'ol') {
    return h.ol
      .key(key)
      .children(
        (block.items ?? []).map((item, liIndex) =>
          h.li
            .key(`${key}-${String(liIndex)}`)
            .children(renderInlineNodes(h, item, `${key}-${String(liIndex)}`))
        )
      );
  }

  return h.p.key(key).children(renderInlineNodes(h, block.nodes, key));
};

export interface AnnouncementViewOptions<M> {
  readonly announcement: Announcement | null;
  readonly contentDraft: string;
  readonly error: string | null;
  readonly isActiveDraft: boolean;
  readonly loading: boolean;
  readonly onChangeContent: (value: string) => M;
  readonly onChangeTitle: (value: string) => M;
  readonly onInsertSnippet: (snippet: AnnouncementFormatSnippet) => M;
  readonly onRetry: M;
  readonly onSave: M;
  readonly onToggleActive: M;
  readonly saving: boolean;
  readonly titleDraft: string;
  readonly toggling: boolean;
}

export const AnnouncementView = <M>(
  h: Html.H<M>,
  options: AnnouncementViewOptions<M>
) => {
  const previewBlocks = parsePreviewBlocks(options.contentDraft);
  const canToggle =
    options.announcement?.id !== null &&
    options.announcement?.id !== undefined &&
    !options.toggling;

  return AdminPageFrame(h, {
    action: h.div.class('flex items-center gap-2.5').children(
      h.span
        .class('font-barlow text-foreground/55 text-xs')
        .children(options.isActiveDraft ? 'Active' : 'Inactive'),
      AdminSwitch(h, {
        ariaLabel: "Activer l'annonce popup",
        checked: options.isActiveDraft,
        disabled: !canToggle,
        onToggle: () => options.onToggleActive,
      })
    ),
    children: [
      options.error !== null &&
        h.div.class('py-10 text-center').children(
          h.p
            .class('font-barlow text-destructive mb-4 text-sm')
            .children(options.error),
          AdminButton(h, {
            children: ['Réessayer'],
            onPress: options.onRetry,
            variant: 'outline',
          })
        ),
      options.error === null &&
        options.loading &&
        h.div.class('flex justify-center py-16').children(AdminSpinner(h)),
      options.error === null &&
        !options.loading &&
        h.form
          .class('flex flex-col gap-6')
          .on('submit', options.onSave, { preventDefault: true })
          .children(
            h.div.class('flex flex-col gap-2').children(
              h.label
                .attr('for', 'announcement-title')
                .class(
                  'font-barlow text-foreground/70 text-xs font-semibold tracking-[0.12em] uppercase'
                )
                .children('Titre'),
              h.input
                .attrs({
                  id: 'announcement-title',
                  maxlength: '255',
                  placeholder: 'Ex : Célébrez les fêtes avec nous !',
                  type: 'text',
                })
                .class(
                  'border-input bg-white font-barlow focus-visible:border-ring focus-visible:ring-ring/30 h-11 w-full border px-3 text-sm outline-none focus-visible:ring-2'
                )
                .value(options.titleDraft)
                .on('input', ({ value }) => options.onChangeTitle(value))
            ),
            h.div.class('flex flex-col gap-2').children(
              h.label
                .attr('for', 'announcement-content')
                .class(
                  'font-barlow text-foreground/70 text-xs font-semibold tracking-[0.12em] uppercase'
                )
                .children('Contenu (HTML éditorial)'),
              h.div
                .class(
                  'border-border flex flex-wrap gap-1.5 border border-b-0 bg-cream/60 p-2'
                )
                .children(
                  TOOLBAR_ITEMS.map((item) =>
                    h.button
                      .key(item.id)
                      .attr('type', 'button')
                      .class(
                        'border-border font-barlow text-foreground/80 hover:border-primary-solid hover:text-primary-solid focus-visible:ring-ring cursor-pointer border bg-white px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none'
                      )
                      .on('click', options.onInsertSnippet(item.id))
                      .children(item.label)
                  )
                ),
              h.textarea
                .attrs({
                  id: 'announcement-content',
                  placeholder: '<p>Rédigez votre annonce ici...</p>',
                  rows: '9',
                })
                .class(
                  'border-input bg-white font-mono text-foreground focus-visible:border-ring focus-visible:ring-ring/30 w-full border p-3 text-xs leading-relaxed outline-none focus-visible:ring-2'
                )
                .value(options.contentDraft)
                .on('input', ({ value }) => options.onChangeContent(value))
            ),
            h.div
              .class('flex flex-col gap-2')
              .children(
                h.p
                  .class(
                    'font-barlow text-foreground/70 text-xs font-semibold tracking-[0.12em] uppercase'
                  )
                  .children('Aperçu'),
                h.div
                  .class('border-border bg-white border p-5')
                  .children(
                    h.p
                      .class('text-primary mb-3 font-serif text-xl italic')
                      .children(
                        options.titleDraft.trim().length > 0
                          ? options.titleDraft
                          : "Titre de l'annonce"
                      ),
                    previewBlocks.length === 0 &&
                      h.p
                        .class(
                          'font-barlow text-foreground/45 text-sm font-light'
                        )
                        .children('Le contenu apparaîtra ici…'),
                    previewBlocks.length > 0 &&
                      h.div
                        .class(
                          'announcement-content font-barlow text-foreground/80 text-sm font-light'
                        )
                        .children(
                          previewBlocks.map((block, idx) =>
                            renderPreviewBlock(h, block, idx)
                          )
                        )
                  )
              ),
            h.div.children(
              AdminButton(h, {
                children: [
                  AdminIcon(h, 'save'),
                  options.saving ? 'Enregistrement…' : 'Enregistrer',
                ],
                disabled: options.saving,
                type: 'submit',
                variant: 'primary',
              })
            ),
            options.announcement?.updatedAt !== undefined &&
              h.p
                .class('font-barlow text-foreground/45 text-xs')
                .children(
                  `Dernière mise à jour : ${formatFrenchDateTime(options.announcement.updatedAt)}`
                )
          ),
    ],
    description: "Gérez l'annonce qui s'affiche sur la page d'accueil.",
    maxWidth: 'max-w-3xl',
    title: 'Annonce Popup',
  });
};
