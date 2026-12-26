# CineScope Design System

Phase 1 design handoff, reflected in the Phase 2 frontend foundation.

## Principles

- Cinematic artwork with restrained accents; keep metadata and controls legible.
- Distinguish source-backed facts from community opinion and predictions.
- Make language and region visible in discovery and release information.
- Support keyboard access, reduced motion, visible focus, and clear non-color states.

## Visual tokens

| Token | Value |
|---|---|
| Canvas | `#08090B` |
| Surface 1 | `#101216` |
| Surface 2 | `#181B20` |
| Surface 3 | `#22262D` |
| Border | `#30353D` |
| Primary text | `#F5F6F7` |
| Secondary text | `#B4BAC3` |
| Muted text | `#858D98` |
| Cinematic red | `#E33A45` |
| Rating gold | `#F5C451` |

Use Inter/system sans for UI and body text; reserve a restrained serif accent for editorial hero copy. Use 4px spacing increments, 8–12px card radii, 2:3 poster artwork, and a 16:9 backdrop.

## Layout and motion

- Main content max width: 1320px; desktop gutters 48px, tablet 32px, mobile 16–20px.
- Desktop: full primary navigation and anchored search.
- Tablet: compact navigation with secondary links in More.
- Mobile: compact top bar, bottom navigation, full-screen filter/search surfaces, and safe-area-aware floating actions.
- Use 140–220ms control transitions and 240–360ms overlays. Respect `prefers-reduced-motion`.
- Focus rings are clearly visible; buttons include hover, pressed, disabled, and loading states.

## Shared UI patterns

Movie cards retain poster ratio and expose title, language, preview/source status, and rating context. Filter controls show selected chips and a clear action. Loading skeletons match content geometry. Empty and error states give a recovery action. Spoilers require an explicit reveal action.

Dubbed-language availability, regional dates, and streaming providers must remain separately verified and sourced. Unknown facts are labeled as unavailable, not inferred. Ratings and expectations are separate concepts.

## Figma frame outline

Organize foundations and components separately from desktop, tablet, and mobile screen frames. Include loading, empty, error, signed-in, signed-out, spoiler, and permission states. Suggested baseline frame widths: 1440px desktop, 768px and 1024px tablet, and 390px mobile, with 320px narrow-width checks.

