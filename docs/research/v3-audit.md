# V3 Visual Audit — Bellevoire Clone vs Original

Comparing http://localhost:3002 (clone) against https://bellevoire.framer.website/ (original) at 1440×900.

## /

### Hero (y=0)
- [MEDIUM] Logo flower icon differs — original has 8-petal/star sunflower-like glyph; clone has simpler 6-point asterisk/star — likely file: `src/components/icons.tsx` or `src/components/Header.tsx`
- [LOW] Giant "BELLEVOIRE" wordmark slightly larger / cut tighter at viewport edges in clone (likely matches at full width — fine)
- ✓ Hero image, tagline copy, layout match closely

### Welcome section (y=900)
- [HIGH] Excessive vertical whitespace below the "Welcome" copy in clone — original already shows the next hotel image at y=900, clone has empty cream space — section likely too tall — likely file: `src/components/home/WelcomeSection.tsx` or similar
- [MEDIUM] Decorative spirograph circles too prominent / different placement in clone (visible bottom-left/bottom-right) vs subtle/centered in original
- ✓ Headline typography, italic on "in the Heart of Paris", body copy match

### Hotel showcase Montmartre (y=2500)
- [HIGH] Right-side hero image MISSING in clone — original shows large warm-glow building photo filling the right two-thirds of the section; clone shows only left-side label/text and an empty cream void where the big image should be — likely file: `src/components/home/HotelShowcase.tsx` (Montmartre block)
- [MEDIUM] Layout structure for hotel block differs — original is a 2-column "label-left, image-right" layout with overlapping smaller image; clone appears to have only the smaller image staggered below
- [MEDIUM] Page is significantly taller in clone vs original — y=2500 in clone still shows tail end of the welcome heading at the top, suggesting cumulative spacing offset

### Hotels grid + Services intro (y=4500)
- [HIGH] Right hotel image (cactus/door villa wide photo) MISSING in clone — original shows 2 hotel photos side-by-side (small arch left + LARGE building right); clone shows only the left arch image, right side empty cream
- [HIGH] "Personalized Services" heading appears way later on clone (still mid-viewport at y=4500 vs already past it on original) — confirms cumulative excessive vertical padding throughout the page
- ✓ "Personalized" / italic "Services" typography matches

## /about

### Hero (y=0)
- [HIGH] "Bellevoire Story" headline noticeably smaller in clone (~70% size) vs original — original is ~100px tall, clone closer to ~60px — likely file: `src/app/about/page.tsx` or About hero component
- [HIGH] "Discover the essence of Bellevoire" subtitle wraps to 2 lines in original, single line in clone — the headline element is sized smaller and the subtitle text size is smaller too
- [MEDIUM] "Bellevoire" logo lockup top-left appears partially clipped/faded in clone (only "ellovoire" visible, likely color/contrast issue against dark hero)
- [MEDIUM] Hero image positioning — original frames the lobby with chandeliers + carpet centered; clone appears slightly cropped narrower (could just be different image resolution)

### Welcome to Bellevoire (y=900)
- [HIGH] Decorative 5-star ornament above "Welcome to Bellevoire" headline MISSING in clone — likely file: about page hero/welcome component
- [HIGH] Portrait image of woman in blue blazer on the LEFT side completely MISSING in clone — clone shows empty space where image should be — likely file: `src/app/about/page.tsx` two-column section
- [MEDIUM] "THE BELLEVOIRE STORY" eyebrow label moved/repositioned — appears centered below title in original, mis-aligned right column in clone
- [MEDIUM] "Bellevoire Champs-Élysées" formatting differs — original uses muted gray text for hotel descriptions, clone shows them all bold-prefixed; original uses italic/serif consistently while clone has em-dash spacing tightness issue

### Our History (y=2500)
- [HIGH] Chandelier/curtained room background image MISSING — original has the entire "Our History" block overlaid on a full-bleed chandelier+drapes photo as backdrop; clone is plain cream background — likely file: about page History section component
- [HIGH] Tilted/rotated card layout MISSING — original uses a slightly rotated white "card" containing the body text, anchored over the photo; clone is flat left-aligned text only
- [HIGH] Decorative flower/star ornament above "Our History" text MISSING in clone — original has a small black star symbol prefixing the body copy

## /services

### Hero (y=0)
- [HIGH] Hero image WRONG — clone uses lake/rocks landscape with chair+coffee table; original uses wood table with bowl + linen cloth in foreground, mossy moor view through window — likely file: `src/app/services/page.tsx` hero image src
- [HIGH] "Bellevoire Experience" headline layout differs — original stacks "Bellevoire" above italic "Experience" (2 lines); clone shows single line — likely larger font / different break in original
- [MEDIUM] Subtitle copy missing trailing period in clone ("designed around you" vs "designed around you.")
- [MEDIUM] Subtitle wraps differently (more compressed in clone)

### After hero (y=1500)
- [HIGH] Two-up image gallery (lakeside chair + window meditation) MISSING entirely in clone — clone is blank cream void at this scroll position — likely file: services page secondary imagery section
- [HIGH] Decorative spirograph/curl line art that overlays this section in original is missing in clone

## /activities

### Hero (y=0)
- [MEDIUM] Subtitle ("Explore activities that connect you to the soul of Paris") missing trailing period in clone
- [MEDIUM] Subtitle wraps differently (clone breaks at "to the / soul" vs original "connect / you to the soul")
- ✓ Hero image, "Discover & Do" headline typography (italic Do) match closely

### Sailboat / "Designed for You" (y=1500)
- [HIGH] Sailboat full-bleed photo (woman on yacht) MISSING in clone — clone shows blank cream space where the photo should be — likely file: activities page mid-section component

## /gallery

### Hero (y=0)
- [HIGH] Hero LAYOUT completely different — original is a CREAM background with "Our gallery" left-aligned + filter tabs (BELLEVOIRE MONTMARTRE / CHAMPS-ÉLYSÉES / SAINT-GERMAIN) on left + leaf decoration on right + photo grid starting from bottom-right; clone has a full-bleed lakeside photo with text overlay (treats it like other page heroes) — likely file: `src/app/gallery/page.tsx`
- [HIGH] Hotel filter tabs (Montmartre / Champs-Élysées / Saint-Germain) MISSING in clone — these are critical interactive filters
- [HIGH] Decorative leaf/branch illustration (right side) missing in clone
- [MEDIUM] "Our gallery" title color/contrast — original uses dark text on cream; clone uses white text on dark photo (because of layout mismatch above)
- [MEDIUM] Subtitle period missing in clone

### Gallery grid (y=1500)
- [HIGH] Photo grid + sticky hotel-filter sidebar layout MISSING in clone — clone shows blank cream void; original shows 2-column grid of hotel photos with sticky filter labels on left
- [HIGH] Gallery photos themselves missing — likely clone is using a different gallery layout (maybe a marquee/strip elsewhere) rather than the masonry grid pattern of the original

## /contact

### Hero (y=0)
- [HIGH] "Let's Connect" headline is significantly smaller and very low-contrast in clone (white-on-light-staircase is barely legible) — likely missing a backdrop scrim/dim overlay or wrong text shadow — likely file: contact page hero
- [HIGH] Headline size noticeably smaller in clone (~50% of original)
- [MEDIUM] Bellevoire logo top-left appears washed out / barely visible against bright lobby background — needs a darker logo color or scrim
- [MEDIUM] Subtitle has no period in clone; wraps differently (clone wraps "stay or have / a special request"; original "your / stay or have a special request")
- ✓ Hero image (grand staircase) matches

## /book

### Hero (y=0)
- [HIGH] Entire booking FORM MISSING from hero in clone — original immediately shows "Book Your Stay" title + booking form with First name / Last name / Email / Phone / Select Hotel fields + "Add-On Services" and "Add-On Activities" sidebar; clone shows generic Mont Saint-Michel full-bleed photo with overlay title — likely file: `src/app/book/page.tsx` is using the wrong layout pattern
- [HIGH] "Add-On Services" and "Add-On Activities" sections MISSING in clone hero
- [HIGH] Decorative leaf/branch illustration on right side of hero MISSING in clone
- [HIGH] Background — original is cream flat; clone uses dark photo. Wrong overall theme
- [MEDIUM] Subtitle text rendering — clone has it as overlay over photo, original is in normal serif on cream, larger size

## /hotels/bellevoire-montmartre

### Hero (y=0)
- [HIGH] Hero IMAGE differs — original uses moody night lake/cabin photo; clone uses bright warm modern building. Likely correct image asset is missing
- [HIGH] Hero text alignment differs — original is bottom-LEFT aligned ("Welcome to" on top, "Bellevoire" / "Montmartre" stacked across 2 lines); clone is CENTERED with title on single line + "BOOK NOW" CTA below
- [MEDIUM] Original has no visible "BOOK NOW" CTA in hero (only in scroll-down navbar); clone shows CTA prominently in hero center

### Mid-page (y=1500)
- [HIGH] Three-image staggered gallery (warm exterior + glass interior + outdoor cafe table) MISSING in clone — clone shows only "Rooms & Suites" heading text, no gallery
- [HIGH] "Rooms & Suites" heading alignment differs — original is LEFT-aligned with body copy on left; clone is CENTERED with copy below — likely file: hotel detail page Rooms section component
- [HIGH] Decorative spirograph circle pattern visible behind original's gallery is missing in clone

## Cross-cutting issues

- [HIGH] Logo flower icon is consistently a simpler 6-point asterisk in clone vs the proper 8-petal sunflower glyph in original — affects every page header — `src/components/icons.tsx` or wherever the brand logo SVG lives
- [HIGH] Multiple pages have section images, secondary photo galleries, or full-bleed image blocks missing — appears to be a systematic image-rendering issue (broken paths, conditional rendering, or unimplemented sections). Check `public/images/` and component image references
- [MEDIUM] Page heights are systematically taller in clone — extra vertical padding between sections compared to original
- [MEDIUM] Subtitle/heading copy frequently missing trailing periods across pages (Activities, Gallery, Contact)
- [MEDIUM] No "stars" or decorative ornament glyphs (5-pointed star groups, single asterisks) used as section dividers/eyebrows in clone

## Notes

- Bottom-left of every clone page shows a "N" circle badge — Next.js dev mode indicator, not a real divergence. Ignore.
- Clone background spirograph/curl decorations are placed but appear larger and bottom-anchored vs subtle and well-distributed in original.
