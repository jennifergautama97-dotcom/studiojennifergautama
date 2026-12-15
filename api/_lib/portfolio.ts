import type { PhotoShot, PhotoStage } from './types';

interface PortfolioPhoto {
  url: string;
  stage: PhotoStage;
  shot: PhotoShot;
  note: string;
}

interface PortfolioProject {
  summary: string;
  heroImageUrl: string;
  photos: PortfolioPhoto[];
}

// Copy and photos from the public portfolio pages, keyed by lowercase project name. Used once to fill
// in projects that were saved without them; after that the admin's version is the real one.
export const PORTFOLIO: Record<string, PortfolioProject> = {
  'beth cafe': {
    summary: 'Tucked along Upper Thomson, Beth (@welcometobeth) moves effortlessly from sunlit cafe by day to slow-burning wine bar by night. We designed it to feel less like a restaurant, more like a memory - warm, lived-in, quietly confident. Think olive oil wood tones, terracotta floors, hand-finished textures, and lighting that softens as the day winds down. Familiar, but with a wink. Honest, but a little flirtatious. A space to eat, drink, linger - and maybe fall in love a little.\n\nProject type: F&B\nScope: Interior design + construction management\nYear: 2025',
    heroImageUrl: '/hero.jpg',
    photos: [
      { url: '/hero.jpg', stage: 'after', shot: 'wide', note: 'Beth Cafe communal table with pendant light and lemon centrepiece' },
      { url: '/IMG_9506.jpg', stage: 'after', shot: 'wide', note: 'Beth Cafe interior' },
      { url: '/IMG_9569.jpg', stage: 'after', shot: 'wide', note: 'Beth Cafe interior' },
      { url: '/IMG_9598.jpg', stage: 'after', shot: 'wide', note: 'Beth Cafe interior' },
      { url: '/IMG_9637.jpg', stage: 'after', shot: 'wide', note: 'Beth Cafe interior' },
      { url: '/IMG_9769.jpg', stage: 'after', shot: 'wide', note: 'Beth Cafe interior' },
      { url: '/IMG_9782.jpg', stage: 'after', shot: 'wide', note: 'Beth Cafe interior' },
      { url: '/IMG_9792.jpg', stage: 'after', shot: 'wide', note: 'Beth Cafe interior' },
      { url: '/IMG_9808copy.jpg', stage: 'after', shot: 'wide', note: 'Beth Cafe interior' },
      { url: '/IMG_9845.jpg', stage: 'after', shot: 'detail', note: 'Beth Cafe service counter detail' },
      { url: '/IMG_9861.jpg', stage: 'after', shot: 'wide', note: 'Beth Cafe interior' },
    ],
  },
  'ang mo kio': {
    summary: 'This one\'s for a cat who technically doesn\'t live here anymore, and an owner who designed around the memory anyway. Color does the heavy lifting - contrasts that shouldn\'t work together but do, surfaces picked because they survive claws and forgetful watering schedules alike. Nothing precious, nothing that asks to be babied. A rental that doesn\'t act like one.\n\nProject type: Residential - HDB resale\nScope: Interior design\nYear: 2024',
    heroImageUrl: '/cindy-hero.jpg',
    photos: [
      { url: '/cindy-hero.jpg', stage: 'after', shot: 'wide', note: 'Ang Mo Kio living room with arched lit niche' },
      { url: '/cindy-IMG_8915.jpg', stage: 'after', shot: 'wide', note: 'Ang Mo Kio interior' },
      { url: '/cindy-IMG_9007.jpg', stage: 'after', shot: 'wide', note: 'Ang Mo Kio interior' },
      { url: '/cindy-IMG_9086.jpg', stage: 'after', shot: 'wide', note: 'Ang Mo Kio interior' },
      { url: '/cindy-IMG_9137.jpg', stage: 'after', shot: 'wide', note: 'Ang Mo Kio interior' },
      { url: '/cindy-IMG_9189.jpg', stage: 'after', shot: 'wide', note: 'Ang Mo Kio interior' },
      { url: '/cindy-IMG_9224.jpg', stage: 'after', shot: 'wide', note: 'Ang Mo Kio interior' },
      { url: '/cindy-IMG_9353.jpg', stage: 'after', shot: 'wide', note: 'Ang Mo Kio interior' },
      { url: '/cindy-IMG_9375.jpg', stage: 'after', shot: 'wide', note: 'Ang Mo Kio interior' },
    ],
  },
  'rumah nyata': {
    summary: 'Rumah Nyata is a 900 sqm, three-storey family home in Jakarta, shaped by quiet conviction. Soft yet assured, the house expresses boldness through subtle architectural gestures - slanted walls, gentle curves, and rounded edges that guide movement and light. Each space carries its own colour palette and character, thoughtfully attuned to its occupants. Together, they create a layered home where contrast feels calm, and luxury reveals itself in restraint and intention.\n\nProject type: Landed residential\nScope: Interior design + project management',
    heroImageUrl: '/rumah-hero.jpg',
    photos: [
      { url: '/rumah-hero.jpg', stage: 'render', shot: 'wide', note: 'Rumah Nyata exterior facade at dusk' },
      { url: '/rumah-photo-1.jpg', stage: 'render', shot: 'wide', note: 'Rumah Nyata walk-in wardrobe render' },
      { url: '/rumah-masterbath.jpg', stage: 'render', shot: 'wide', note: 'Rumah Nyata master bathroom render' },
      { url: '/rumah-cabinet-view.jpg', stage: 'render', shot: 'detail', note: 'Rumah Nyata cabinetry detail render' },
      { url: '/rumah-render-1.jpg', stage: 'render', shot: 'wide', note: 'Rumah Nyata interior render' },
      { url: '/rumah-render-2.jpg', stage: 'render', shot: 'wide', note: 'Rumah Nyata interior render' },
      { url: '/rumah-render-v3.jpg', stage: 'render', shot: 'wide', note: 'Rumah Nyata interior render' },
      { url: '/rumah-photo-2.jpg', stage: 'render', shot: 'wide', note: 'Rumah Nyata interior render' },
      { url: '/rumah-site.jpg', stage: 'render', shot: 'wide', note: 'Rumah Nyata site plan' },
    ],
  },
  'the bloom': {
    summary: 'An English language school on a busy corner of Vientiane, shaped around one idea: learning shouldn\'t stop at the classroom door. Rounded classrooms gather like petals around a daylit atrium, and the stairs, landings and café between them become places to meet, talk and practise. Students connect as they arrive, grow as they move up through the building, and bloom as they find their confidence. Bronze bands wrap each curved floor edge, a quiet nod to the grooves of Lao woodcarving.\n\nProject type: English language and study abroad school\nScope: Architecture + interior concept\nHeight: 8 floors\nClient: UTD Education\nDesigned with: Aji B.',
    heroImageUrl: '/bloom-day.jpg',
    photos: [
      { url: '/bloom-day.jpg', stage: 'render', shot: 'wide', note: 'The Bloom by day: a glass tower wrapped in curved bronze bands, with students walking past the planted street edge' },
      { url: '/bloom-corner.jpg', stage: 'render', shot: 'wide', note: 'The Bloom street corner at sunset, rounded classroom bays rising above the sheltered entrance' },
      { url: '/bloom-night.jpg', stage: 'render', shot: 'wide', note: 'The Bloom at night, every floor lit behind the curved bronze bands' },
      { url: '/bloom-stair.jpg', stage: 'render', shot: 'wide', note: 'The Bloom render: arrival and social stair' },
      { url: '/bloom-amphi.jpg', stage: 'render', shot: 'wide', note: 'The Bloom render: informal learning amphitheatre' },
      { url: '/bloom-commons.jpg', stage: 'render', shot: 'wide', note: 'The Bloom render: vertical learning commons' },
      { url: '/bloom-cafe.jpg', stage: 'render', shot: 'wide', note: 'The Bloom render: café and lift lobby' },
      { url: '/bloom-classroom.jpg', stage: 'render', shot: 'wide', note: 'The Bloom render: the classroom' },
      { url: '/bloom-terrace.jpg', stage: 'render', shot: 'wide', note: 'The Bloom render: penthouse terrace' },
      { url: '/bloom-section.jpg', stage: 'render', shot: 'wide', note: 'Eight-floor concept section: lobby and lawn, atrium stair, teaching floors, planted terrace and the home above' },
      { url: '/bloom-materials.jpg', stage: 'render', shot: 'wide', note: 'Material board: bronze anodised aluminium, clear glazing, fluted timber, pale timber, fair-faced concrete, UTD yellow and deep navy' },
    ],
  },
  'keat hong grange': {
    summary: 'The homeowners were torn between two loves: a little French charm, and the warmth of real wood. This home is what happens when you stop choosing. Arches soften the walls and glow from within. Glass-paned doors, panelled cabinets and slim brass pulls bring the French touches; oak and walnut bring the warmth, pale in the kitchen and deep at the dining room door. Herringbone runs underfoot the whole way through, and everything else stays calm enough to let it breathe.\n\nThe idea was a home that feels as if it has been lived in and loved for years, even on the day the keys are handed over.\n\nProject type: Residential - BTO\nScope: Interior design + project management',
    heroImageUrl: '/held-living-hero.jpg',
    photos: [
      { url: '/held-living-hero.jpg', stage: 'render', shot: 'wide', note: 'Keat Hong Grange living and dining room with arched lit niches, cream sofa and city view windows' },
      { url: '/held-living-tv.jpg', stage: 'render', shot: 'wide', note: 'Keat Hong Grange living room TV wall with arched shelving niches and walnut cabinets' },
      { url: '/held-living-front.jpg', stage: 'render', shot: 'wide', note: 'Keat Hong Grange living room feature wall facing the windows, herringbone floor' },
      { url: '/held-dining-bar.jpg', stage: 'render', shot: 'wide', note: 'Keat Hong Grange dining area with wine display cabinet, glass kitchen doors and landscape prints' },
      { url: '/held-dining-view.jpg', stage: 'render', shot: 'wide', note: 'Keat Hong Grange view from the sofa toward the dining table and full-height wardrobes' },
      { url: '/held-pantry.jpg', stage: 'render', shot: 'wide', note: 'Keat Hong Grange pantry with lit wine display, coffee station and walnut glass doors to the kitchen' },
      { url: '/held-kitchen.jpg', stage: 'render', shot: 'wide', note: 'Keat Hong Grange kitchen with oak cabinets, plaster hood and built-in tall units' },
      { url: '/held-kitchen-counter.jpg', stage: 'render', shot: 'wide', note: 'Keat Hong Grange kitchen counter with tiled backsplash, spice rack and glass doors to the service yard' },
      { url: '/held-bedroom-wardrobe.jpg', stage: 'render', shot: 'wide', note: 'Keat Hong Grange bedroom with wardrobe, lit bag display and timber vanity' },
      { url: '/held-bedroom-vanity.jpg', stage: 'render', shot: 'wide', note: 'Keat Hong Grange bedroom vanity and wardrobe looking toward the ensuite' },
      { url: '/held-bathroom.jpg', stage: 'render', shot: 'wide', note: 'Keat Hong Grange bathroom with brushed brass shower, oval mirror and floating oak vanity' },
    ],
  },
  'ghim moh': {
    summary: 'A quiet retreat where soft neutrals, warm wood tones, and gentle curves set the rhythm for unhurried living. Flowing curtains trace the home\'s curved edges, softening the transition between spaces and lending a sense of lightness and movement. Clean-lined cabinetry, muted textures, and subtle contrasts bring a quiet balance between warmth and simplicity. Like the ease of a slow Sunday morning, every corner invites you to settle in, slow down, and stay a little longer.\n\nProject type: Residential - HDB resale\nScope: Interior design + project management',
    heroImageUrl: '/ghim-moh-hero.jpg',
    photos: [
      { url: '/ghim-moh-hero.jpg', stage: 'render', shot: 'wide', note: 'Ghim Moh curved sheer curtain wall leading to the hallway, beside a full-height mirror reflecting the dining area' },
      { url: '/ghim-moh-living.jpg', stage: 'render', shot: 'wide', note: 'Ghim Moh living room seen from the marble dining table, with sheer curtains and city view' },
      { url: '/ghim-moh-living-curtain.jpg', stage: 'render', shot: 'wide', note: 'Ghim Moh curved curtain wall and mirrored panels between the living room and hallway' },
      { url: '/ghim-moh-dining.jpg', stage: 'render', shot: 'wide', note: 'Ghim Moh dining area with marble table, oak cabinetry and cove lighting, reflected in the mirror wall' },
      { url: '/ghim-moh-kitchen.jpg', stage: 'render', shot: 'wide', note: 'Ghim Moh galley kitchen in light oak and white, leading to the window' },
      { url: '/ghim-moh-kitchen-hob.jpg', stage: 'render', shot: 'wide', note: 'Ghim Moh kitchen hob and cove-lit backsplash, opening onto the dining area' },
      { url: '/ghim-moh-bedroom.jpg', stage: 'render', shot: 'wide', note: 'Ghim Moh bedroom with curved floating vanity, lit shelving and full-height wardrobe' },
      { url: '/ghim-moh-bathroom.jpg', stage: 'render', shot: 'wide', note: 'Ghim Moh bathroom with travertine-look basin, backlit round mirror and black fittings' },
    ],
  },
  'circuit road': {
    summary: 'This flat doesn\'t announce what it\'s done, even though it moved a whole room to prove a point. The old master gave up its size to become a study you could disappear into, and a wardrobe deep enough to forget what season it is. The common room, in turn, learned to hold a bed like it always meant to. Pale oak leans against darker walnut without asking permission. A marble island holds the kitchen\'s only real drama. Everything else stays quiet, the way conviction usually does.\n\nProject type: Residential - BTO\nScope: Interior design + project management',
    heroImageUrl: '/room-hero.jpg',
    photos: [
      { url: '/room-hero.jpg', stage: 'render', shot: 'wide', note: 'Circuit Road kitchen with marble waterfall island' },
      { url: '/room-view-1.jpg', stage: 'render', shot: 'wide', note: 'Circuit Road interior render' },
      { url: '/room-view-2.jpg', stage: 'render', shot: 'wide', note: 'Circuit Road interior render' },
      { url: '/room-view-3.jpg', stage: 'render', shot: 'wide', note: 'Circuit Road interior render' },
      { url: '/room-view-4.jpg', stage: 'render', shot: 'wide', note: 'Circuit Road interior render' },
      { url: '/room-view-5.jpg', stage: 'render', shot: 'wide', note: 'Circuit Road interior render' },
      { url: '/room-view-6.jpg', stage: 'render', shot: 'wide', note: 'Circuit Road interior render' },
      { url: '/room-view-7.jpg', stage: 'render', shot: 'wide', note: 'Circuit Road interior render' },
      { url: '/room-view-8.jpg', stage: 'render', shot: 'wide', note: 'Circuit Road interior render' },
      { url: '/room-view-9.jpg', stage: 'render', shot: 'wide', note: 'Circuit Road interior render' },
      { url: '/room-plan.jpg', stage: 'render', shot: 'wide', note: 'Circuit Road floor plan' },
    ],
  },
  'amber road': {
    summary: 'A home with a little history and a lot of character, made for long dinners and unhurried evenings. Warm earthy tones and deep reds give it a lived-in richness, like an old neighbourhood trattoria that never quite closes. Nothing feels too matched or too precious. It\'s a mix of pieces that seem to have been collected over time, each with its own story. Light moves easily from room to room, and the home feels open and generous, as if guests are always welcome. It\'s a place where the table stays set, the wine stays open, and nobody is in a rush to leave.\n\nProject type: Residential - condo resale\nScope: Interior design + project management',
    heroImageUrl: '/checkered-living.jpg',
    photos: [
      { url: '/checkered-living.jpg', stage: 'render', shot: 'wide', note: 'Amber Road living and dining room looking toward the arched doorway and checkerboard entry' },
      { url: '/checkered-living-wall.jpg', stage: 'render', shot: 'wide', note: 'Amber Road living room with terracotta feature wall and cognac tufted sofa' },
      { url: '/checkered-dining.jpg', stage: 'render', shot: 'wide', note: 'Amber Road dining area with mismatched chairs and wine and book shelving' },
      { url: '/checkered-kitchen.jpg', stage: 'render', shot: 'wide', note: 'Amber Road oak kitchen with marble island and glass-panelled doors to the dining room' },
      { url: '/checkered-section.jpg', stage: 'render', shot: 'wide', note: 'Amber Road section through the dining area and kitchen' },
      { url: '/checkered-section-2.jpg', stage: 'render', shot: 'wide', note: 'Amber Road section through the entry wardrobe wall and dining shelving' },
    ],
  },
  'veridian @ bishan': {
    summary: 'A resale flat restyled rather than rebuilt - the right pieces in the right places. Light oak, bentwood and soft linen warm up the existing marble floors and curved cornices, while layered lamps do what the ceiling lights can\'t, pooling a low, golden glow from corner to corner. A round table anchors the room as a place to eat, work and linger, and a deep green sofa with a pop of orange keeps it from feeling too precious. A home that comes into its own once the sun goes down.\n\nProject type: Residential - HDB resale\nScope: Interior styling',
    heroImageUrl: '/lamplight-cover.jpg',
    photos: [
      { url: '/lamplight-cover.jpg', stage: 'after', shot: 'wide', note: 'Veridian @ Bishan dining corner under a glowing pleated pendant, with taupe curtains and a round oak table' },
      { url: '/lamplight-dining.jpg', stage: 'after', shot: 'wide', note: 'Veridian @ Bishan dining corner with round oak table, bentwood chairs and pleated pendant light' },
      { url: '/lamplight-living-dining.jpg', stage: 'after', shot: 'wide', note: 'Veridian @ Bishan view from the sofa across to the dining corner' },
      { url: '/lamplight-corner.jpg', stage: 'after', shot: 'wide', note: 'Veridian @ Bishan corner with standing mirror, bamboo plant and mushroom lamp' },
      { url: '/lamplight-living.jpg', stage: 'after', shot: 'wide', note: 'Veridian @ Bishan living room with taupe curtains, green sofa and oak coffee table' },
      { url: '/lamplight-before-1.jpg', stage: 'before', shot: 'wide', note: 'Veridian @ Bishan before styling: dining area with upright piano and crystal chandelier' },
      { url: '/lamplight-before-2.jpg', stage: 'before', shot: 'wide', note: 'Veridian @ Bishan before styling: empty living room with built-in TV feature wall' },
    ],
  },
};

// The Bloom was first added to the admin under this name
PORTFOLIO['utd integrated complex'] = PORTFOLIO['the bloom'];
