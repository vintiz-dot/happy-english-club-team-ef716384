// Pictures for the lesson decks' words (owner, 9 Dec 2026: "add images and
// illustrations and examples into the slides", then "find real images": the first
// version's emoji drawings were misleading). Each word maps to a real photo from
// Wikimedia Commons in public/deck-photos, chosen by eye from the Wikidata image of
// the word's Wikipedia article (paintings, diagrams, drawings and unclear photos
// were turned down). Colours are plain swatches and shapes simple drawings
// (color-*.svg, shape-*.svg). A word with no honest photo is left out: a wrong
// picture teaches the wrong word, so no picture is better than a guess (abstract
// words such as "benefit" or "adjective" have none on purpose).
//
// Photos are small (320 px, about 18 KB) so a slide loads at once on the classroom
// laptop. Their authors and licences are in public/deck-photos/credits.json and on
// /deck-photos/credits.html, linked under the photos on the slides. To add or change
// one: scripts/deck-pictures (request.json, then run the deck-pictures workflow by hand on your branch), check the
// candidates by eye, then add the line here; lesson-decks-revamp.test.mjs checks
// every line points to a file that exists and has a credit.
//
// A word can mean two things ("watch" on a wrist, "watch" an ant): a photo is looked up by the unit as well as
// the word. See UNIT_PICTURES below before you add a word that another unit already teaches.
//
// Pure; no imports (the pgtest suites load it).

/** Where the photo credits are listed (the licences ask for attribution). */
export const PHOTO_CREDITS = "/deck-photos/credits.html";

export const PICTURES: Record<string, string> = {
  "advertisement": "advertisement.jpg",
  "agriculture / farmer": "agriculture-farmer.jpg",
  "airplane": "airplane.jpg",
  "airport": "airport.jpg",
  "ambulance": "ambulance.jpg",
  "angelfish": "angelfish.jpg",
  "apartment": "apartment.jpg",
  "artist / carve / wood": "artist-carve-wood.jpg",
  "astronaut": "astronaut.jpg",
  "axe": "axe.jpg",
  "babies": "babies.jpg",
  "baker": "baker.jpg",
  "ballet": "ballet.jpg",
  "balloon": "balloon.jpg",
  "baseball": "baseball.jpg",
  "basketball": "basketball.jpg",
  "bassoon": "bassoon.jpg",
  "bathtub": "bathtub.jpg",
  "beans": "beans.jpg",
  "bee": "bee.jpg",
  "beekeeper": "beekeeper.jpg",
  "beetle": "beetle.jpg",
  "bench": "bench.jpg",
  "berries": "berries.jpg",
  "bicycle": "bicycle.jpg",
  "big family": "big-family.jpg",
  "bird": "bird.jpg",
  "black": "color-black.svg",
  "blossom": "blossom.jpg",
  "blue": "color-blue.svg",
  "bluebird": "bluebird.jpg",
  "boa constrictor": "boa-constrictor.jpg",
  "board game": "board-game.jpg",
  "boat": "boat.jpg",
  "broom": "broom.jpg",
  "brown": "color-brown.svg",
  "bud": "bud.jpg",
  "build a snowman": "build-a-snowman.jpg",
  "build a tree house": "build-a-tree-house.jpg",
  "bus": "bus.jpg",
  "bush": "bush.jpg",
  "butterfly": "butterfly.jpg",
  "cable car": "cable-car.jpg",
  "cafeteria": "cafeteria.jpg",
  "camera": "camera.jpg",
  "camp": "camp.jpg",
  "candle": "candle.jpg",
  "canyon": "canyon.jpg",
  "carrots": "carrots.jpg",
  "carton": "carton.jpg",
  "cell phone": "cell-phone.jpg",
  "cello": "cello.jpg",
  "chair": "chair.jpg",
  "chalk": "chalk.jpg",
  "chick": "chick.jpg",
  "city": "city.jpg",
  "clarinet": "clarinet.jpg",
  "classroom": "classroom.jpg",
  "cliff": "cliff.jpg",
  "climb": "climb.jpg",
  "clinic": "clinic.jpg",
  "clock": "clock.jpg",
  "clouds": "clouds.jpg",
  "cloudy": "cloudy.jpg",
  "coast": "coast.jpg",
  "coffee": "coffee.jpg",
  "collage": "collage.jpg",
  "color wheel": "color-wheel.jpg",
  "colored pencils": "colored-pencils.jpg",
  "competition": "competition.jpg",
  "computer": "computer.jpg",
  "computer mouse": "computer-mouse.jpg",
  "concert": "concert.jpg",
  "conductor": "conductor.jpg",
  "continent": "continent.jpg",
  "cook": "cook.jpg",
  "cookie": "cookie.jpg",
  "coral": "coral.jpg",
  "cornfield": "cornfield.jpg",
  "couch": "couch.jpg",
  "cow": "cow.jpg",
  "crab": "crab.jpg",
  "crane": "crane.jpg",
  "crescent": "shape-crescent.svg",
  "cricket": "cricket.jpg",
  "crop / field": "crop-field.jpg",
  "crossing guard": "crossing-guard.jpg",
  "crosswalk": "crosswalk.jpg",
  "crowd": "crowd.jpg",
  "crowded": "crowded.jpg",
  "cry": "cry.jpg",
  "curry": "curry.jpg",
  "cycle": "cycle.jpg",
  "cymbals": "cymbals.jpg",
  "department store": "department-store.jpg",
  "desert": "desert.jpg",
  "diary": "diary.jpg",
  "direction": "direction.jpg",
  "diver": "diver.jpg",
  "djembe": "djembe.jpg",
  "doll": "doll.jpg",
  "dolphin": "dolphin.jpg",
  "door": "door.jpg",
  "doorbell": "doorbell.jpg",
  "doorknob": "doorknob.jpg",
  "dress": "dress.jpg",
  "drink hot chocolate": "drink-hot-chocolate.jpg",
  "drought": "drought.jpg",
  "drugstore": "drugstore.jpg",
  "drum": "drum.jpg",
  "eagle": "eagle.jpg",
  "earthquake / plate": "earthquake-plate.jpg",
  "eat ice cream": "eat-ice-cream.jpg",
  "ecosystem": "ecosystem.jpg",
  "eggs": "eggs.jpg",
  "electricity": "electricity.jpg",
  "elephant": "elephant.jpg",
  "elevator": "elevator.jpg",
  "erupt": "erupt.jpg",
  "escalator": "escalator.jpg",
  "evening": "evening.jpg",
  "explore / discover": "explore-discover.jpg",
  "eyeglasses": "eyeglasses.jpg",
  "factory": "factory.jpg",
  "fall": "fall.jpg",
  "family": "big-family.jpg",
  "farmer": "farmer.jpg",
  "father": "father.jpg",
  "feathers": "feathers.jpg",
  "field": "field.jpg",
  "fire engine": "fire-engine.jpg",
  "fireworks": "fireworks.jpg",
  "fish": "fish.jpg",
  "fishing": "fishing.jpg",
  "flow": "flow.jpg",
  "flower": "flower.jpg",
  "flute": "flute.jpg",
  "fly a kite": "fly-a-kite.jpg",
  "fog": "fog.jpg",
  "folk dance": "folk-dance.jpg",
  "food": "food.jpg",
  "foot": "foot.jpg",
  "forehead": "forehead.jpg",
  "fountain": "fountain.jpg",
  "freeze": "freeze.jpg",
  "freezer": "freezer.jpg",
  "friend": "friend.jpg",
  "frog": "frog.jpg",
  "fruit": "fruit.jpg",
  "fur": "fur.jpg",
  "garden": "garden.jpg",
  "gardener": "gardener.jpg",
  "gift": "gift.jpg",
  "gills": "gills.jpg",
  "gingerbread": "gingerbread.jpg",
  "glass": "glass.jpg",
  "glassblower": "glassblower.jpg",
  "globe": "globe.jpg",
  "glue": "glue.jpg",
  "go to bed": "go-to-bed.jpg",
  "go to the beach": "go-to-the-beach.jpg",
  "goat": "goat.jpg",
  "goggles": "goggles.jpg",
  "goldfish": "goldfish.jpg",
  "golf": "golf.jpg",
  "grapes": "grapes.jpg",
  "grass": "grass.jpg",
  "grasshopper": "grasshopper.jpg",
  "green": "color-green.svg",
  "hail": "hail.jpg",
  "hamster": "hamster.jpg",
  "hand": "hand.jpg",
  "harvest": "harvest.jpg",
  "hat": "hat.jpg",
  "headache": "headache.jpg",
  "headphones": "headphones.jpg",
  "helicopter": "helicopter.jpg",
  "hike": "hike.jpg",
  "hive": "hive.jpg",
  "hockey": "hockey.jpg",
  "honeybee": "honeybee.jpg",
  "horse": "horse.jpg",
  "hospital": "hospital.jpg",
  "hotel": "hotel.jpg",
  "hummingbird": "hummingbird.jpg",
  "humpback whale": "humpback-whale.jpg",
  "ice": "ice.jpg",
  "ice pop": "ice-pop.jpg",
  "ice skating": "ice-skating.jpg",
  "icicle": "icicle.jpg",
  "instruments": "instruments.jpg",
  "island": "island.jpg",
  "island / ocean": "island-ocean.jpg",
  "jacket": "jacket.jpg",
  "jar": "jar.jpg",
  "jellyfish": "jellyfish.jpg",
  "juice": "juice.jpg",
  "jump": "jump.jpg",
  "junk food": "junk-food.jpg",
  "kangaroo": "kangaroo.jpg",
  "katydid": "katydid.jpg",
  "kelp": "kelp.jpg",
  "kettle": "kettle.jpg",
  "kilometer": "kilometer.jpg",
  "kitchen": "kitchen.jpg",
  "kite": "kite.jpg",
  "kitten": "kitten.jpg",
  "ladybug": "ladybug.jpg",
  "lake": "lake.jpg",
  "lamp": "lamp.jpg",
  "landfill": "landfill.jpg",
  "laptop": "laptop.jpg",
  "leaf": "leaf.jpg",
  "leafy sea dragon": "leafy-sea-dragon.jpg",
  "leaves": "leaves.jpg",
  "letter": "letter.jpg",
  "library": "library.jpg",
  "lifeguard": "lifeguard.jpg",
  "light bulb": "light-bulb.jpg",
  "lightning": "lightning.jpg",
  "lion": "lion.jpg",
  "liquid": "liquid.jpg",
  "living room": "living-room.jpg",
  "magma / lava": "magma-lava.jpg",
  "make apple pie": "make-apple-pie.jpg",
  "markers": "markers.jpg",
  "market": "market.jpg",
  "market / buyer / seller": "market-buyer-seller.jpg",
  "measurement": "measurement.jpg",
  "medicine": "medicine.jpg",
  "melt / freeze": "melt-freeze.jpg",
  "meter": "meter.jpg",
  "milk": "milk.jpg",
  "mixture / combine": "mixture-combine.jpg",
  "money": "money.jpg",
  "monsoon": "monsoon.jpg",
  "mosaic": "mosaic.jpg",
  "mother": "mother.jpg",
  "motorcycle": "motorcycle.jpg",
  "mountain": "mountain.jpg",
  "mouse": "mouse.jpg",
  "movie theater": "movie-theater.jpg",
  "mural": "mural.jpg",
  "museum": "museum.jpg",
  "music / perform": "music-perform.jpg",
  "musician": "musician.jpg",
  "natural gas": "natural-gas.jpg",
  "neighborhood": "neighborhood.jpg",
  "nest": "nest.jpg",
  "news": "news.jpg",
  "night": "night.jpg",
  "nose": "nose.jpg",
  "ocean": "ocean.jpg",
  "octopus": "octopus.jpg",
  "oil": "oil.jpg",
  "oil painting": "oil-painting.jpg",
  "onions": "onions.jpg",
  "orange": "orange.jpg",
  "orangutan": "orangutan.jpg",
  "orbit": "orbit.jpg",
  "orchard": "orchard.jpg",
  "orchestra": "orchestra.jpg",
  "origami": "origami.jpg",
  "otter": "otter.jpg",
  "oval": "shape-oval.svg",
  "pants": "pants.jpg",
  "paper": "paper.jpg",
  "parade": "parade.jpg",
  "park": "park.jpg",
  "passport": "passport.jpg",
  "pasta": "pasta.jpg",
  "pay / money": "pay-money.jpg",
  "penguin": "penguin.jpg",
  "pet": "pet.jpg",
  "petals": "petals.jpg",
  "pink": "color-pink.svg",
  "pins": "pins.jpg",
  "pitcher": "pitcher.jpg",
  "planet": "planet.jpg",
  "plant": "plant.jpg",
  "plant flowers": "plant-flowers.jpg",
  "plastic bags": "plastic-bags.jpg",
  "plow": "plow.jpg",
  "police officer": "police-officer.jpg",
  "pollution": "pollution.jpg",
  "pond": "pond.jpg",
  "popcorn": "popcorn.jpg",
  "pot": "pot.jpg",
  "potatoes": "potatoes.jpg",
  "power plant": "power-plant.jpg",
  "primary colors": "primary-colors.jpg",
  "puppet show": "puppet-show.jpg",
  "purple": "color-purple.svg",
  "rabbit": "rabbit.jpg",
  "race": "race.jpg",
  "radio": "radio.jpg",
  "rain": "rain.jpg",
  "raincoat": "raincoat.jpg",
  "rainforest": "rainforest.jpg",
  "rainy": "rainy.jpg",
  "raisin": "raisin.jpg",
  "raking leaves": "raking-leaves.jpg",
  "red": "color-red.svg",
  "rescue": "rescue.jpg",
  "ride a bicycle": "ride-a-bicycle.jpg",
  "ride a horse": "ride-a-horse.jpg",
  "river": "river.jpg",
  "robin": "robin.jpg",
  "rock": "rock.jpg",
  "root": "root.jpg",
  "roots": "roots.jpg",
  "rose": "rose.jpg",
  "rural area": "rural-area.jpg",
  "sail": "sail.jpg",
  "sailboat": "sailboat.jpg",
  "salad": "salad.jpg",
  "salt": "salt.jpg",
  "sand / water": "sand-water.jpg",
  "sandwich": "sandwich.jpg",
  "sausages": "sausages.jpg",
  "scales": "scales.jpg",
  "scientist": "scientist.jpg",
  "scissors": "scissors.jpg",
  "screw": "screw.jpg",
  "sculpture": "sculpture.jpg",
  "seal": "seal.jpg",
  "seashell": "seashell.jpg",
  "seaweed": "seaweed.jpg",
  "secondary colors": "secondary-colors.jpg",
  "seed": "seed.jpg",
  "seeds": "seeds.jpg",
  "shelf": "shelf.jpg",
  "shopping": "shopping.jpg",
  "shopping cart": "shopping-cart.jpg",
  "shopping mall": "shopping-mall.jpg",
  "shore": "shore.jpg",
  "shorts": "shorts.jpg",
  "sing": "sing.jpg",
  "ski": "ski.jpg",
  "sledding": "sledding.jpg",
  "sleep": "sleep.jpg",
  "slide": "slide.jpg",
  "smoke": "smoke.jpg",
  "snare drum": "snare-drum.jpg",
  "sneakers": "sneakers.jpg",
  "sneezing": "sneezing.jpg",
  "snow": "snow.jpg",
  "snowflakes": "snowflakes.jpg",
  "snowman": "snowman.jpg",
  "snowy": "snowy.jpg",
  "soccer": "soccer.jpg",
  "soda": "soda.jpg",
  "soil": "soil.jpg",
  "solid / liquid": "solid-liquid.jpg",
  "soup": "soup.jpg",
  "spiral": "shape-spiral.svg",
  "spring": "spring.jpg",
  "sprout": "sprout.jpg",
  "squirrel": "squirrel.jpg",
  "stapler": "stapler.jpg",
  "starfish": "starfish.jpg",
  "statue": "statue.jpg",
  "stickers": "stickers.jpg",
  "stone": "stone.jpg",
  "store": "store.jpg",
  "storm": "storm.jpg",
  "storyteller / tale": "storyteller-tale.jpg",
  "stream": "stream.jpg",
  "street": "street.jpg",
  "suburb": "suburb.jpg",
  "subway": "subway.jpg",
  "sugar": "sugar.jpg",
  "suitcase": "suitcase.jpg",
  "sunflower": "sunflower.jpg",
  "sunlight": "sunlight.jpg",
  "supermarket": "supermarket.jpg",
  "surf": "surf.jpg",
  "surgeon": "surgeon.jpg",
  "swim": "swim.jpg",
  "swimming pool": "swimming-pool.jpg",
  "tablet": "tablet.jpg",
  "take a nap": "take-a-nap.jpg",
  "take pictures": "take-pictures.jpg",
  "tea": "tea.jpg",
  "teacher": "teacher.jpg",
  "temperature": "temperature.jpg",
  "tennis": "tennis.jpg",
  "thermometer": "thermometer.jpg",
  "throw": "throw.jpg",
  "timpani": "timpani.jpg",
  "tissues": "tissues.jpg",
  "tortoise": "tortoise.jpg",
  "town": "town.jpg",
  "traffic jam": "traffic-jam.jpg",
  "traffic light": "traffic-light.jpg",
  "trash": "trash.jpg",
  "tree hollow": "tree-hollow.jpg",
  "triangle": "shape-triangle.svg",
  "trombone": "trombone.jpg",
  "truck": "truck.jpg",
  "truck driver": "truck-driver.jpg",
  "trumpet": "trumpet.jpg",
  "tsunami / wave": "tsunami-wave.jpg",
  "tuba": "tuba.jpg",
  "university": "university.jpg",
  "urban area": "urban-area.jpg",
  "vase": "vase.jpg",
  "vegetables": "vegetables.jpg",
  "vine / weed": "vine-weed.jpg",
  "vines": "vines.jpg",
  "violin": "violin.jpg",
  "volcano": "volcano.jpg",
  "volunteer": "volunteer.jpg",
  "warn": "warn.jpg",
  "wash": "wash.jpg",
  "washcloth": "washcloth.jpg",
  "watch": "watch.jpg",
  "watercolors": "watercolors.jpg",
  "waterfall": "waterfall.jpg",
  "waves": "waves.jpg",
  "wedge": "wedge.jpg",
  "wetland": "wetland.jpg",
  "white": "color-white.svg",
  "wind farm": "wind-farm.jpg",
  "wind turbine": "wind-turbine.jpg",
  "windmill": "windmill.jpg",
  "wings": "wings.jpg",
  "winner": "winner.jpg",
  "winter": "winter.jpg",
  "wolf": "wolf.jpg",
  "wood": "wood.jpg",
  "woods": "woods.jpg",
  "world": "world.jpg",
  "worm": "worm.jpg",
  "yawn": "yawn.jpg",
  "yellow": "color-yellow.svg",
  "zebra": "zebra.jpg",
  "zoo": "zoo.jpg",
};

/**
 * One word, two meanings (12 Dec 2026; the owner's rule of 9 Dec 2026: no misleading pictures). The list above is
 * keyed by the word alone, which put a wristwatch beside "watch: you look at something for a long time", weighing
 * scales beside "scales: small hard pieces on a fish" and a building crane beside "crane: a tall bird". So a photo
 * is looked up by the UNIT as well as the word: a unit that teaches a meaning the word's photo does not show names
 * its own photo here, or null where no photo shows that meaning honestly. The key is unitKey(unit); every screen
 * that shows a word's photo passes the unit the word is taught in.
 *
 * Nothing shows a photo for a unit's word until someone has looked at it beside that unit's meaning:
 * scripts/deck-pictures/checked.json lists each unit's words that were looked at, and lesson-decks-revamp.test.mjs
 * fails for a pictured word that is not there. So when a unit teaches a word that has a photo, read the unit's
 * meaning of the word, look at the photo, and either add the word to that list or give the unit a line here.
 */
export const UNIT_PICTURES: Record<string, Record<string, string | null>> = {
  // Discover 1
  "oxford-discover-2e:1:3": { "orange": "color-orange.svg" }, // the colour ("the color of a carrot"); the word's photo is the fruit
  "oxford-discover-2e:1:8": {
    "watch": "watch-look.jpg", // to look at something for a long time; the word's photo is a wristwatch
    "fall": "fall-drop.jpg", // to drop down to the ground; Unit 7's "fall" is the season, and keeps the word's photo
  },
  "oxford-discover-2e:1:15": { "triangle": "triangle-instrument.jpg" }, // the instrument that goes ting; the word's picture is the shape
  "oxford-discover-2e:1:18": { "go to bed": null }, // to get into bed to sleep: no free photo shows it; the word's photo is an empty bedroom
  // Discover 2
  "oxford-discover-2e:2:1": { "scales": "scales-fish.jpg" }, // small hard pieces on a fish; the word's photo is scales for weighing
  "oxford-discover-2e:2:11": { "fish": "fishing.jpg" }, // to catch fish with a line; the word's photo is the animals
  "oxford-discover-2e:2:18": { "crane": "crane-bird.jpg" }, // the tall bird; the word's photo is the building machine
  // Discover 3
  "oxford-discover-2e:3:6": { "letter": "letter-alphabet.jpg" }, // a sign in the alphabet; Discover 2 Unit 5's "letter" is the one in an envelope
  // Reach Higher 3
  "reach-higher:3:3": { "cycle": null }, // a life cycle: no photo shows it; the word's photo is a person cycling
};

/** A unit's key in UNIT_PICTURES and in scripts/deck-pictures/checked.json: "oxford-discover-2e:2:18". */
export const unitKey = (u: { curriculum: string; level: number; unit: number }): string => `${u.curriculum}:${u.level}:${u.unit}`;

/**
 * The unit a picture-recall item comes from: "This unit", or "Unit 5" of the same book. Null when it cannot be told
 * (the word's usual photo is then used).
 */
export function recallKey(unit: { curriculum: string; level: number; unit: number } | null | undefined, from: string | undefined): string | null {
  if (!unit) return null;
  if (!from || /^this unit$/i.test(from.trim())) return unitKey(unit);
  const m = /^unit (\d+)$/i.exec(from.trim());
  return m ? unitKey({ ...unit, unit: Number(m[1]) }) : null;
}

const clean = (w: string) => w.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim();

function fileFor(word: string, where?: string | null): string | null {
  const w = clean(word);
  const bare = w.replace(/^(a|an|the|to) /, "");
  const own = where ? UNIT_PICTURES[where] : undefined;
  if (own) for (const k of [w, bare]) if (Object.prototype.hasOwnProperty.call(own, k)) return own[k];
  return PICTURES[w] ?? PICTURES[bare] ?? null;
}

/**
 * The photo for a word ("eagle" -> "/deck-photos/eagle.jpg"), or null when it has none. `where` is the unit the
 * word is taught in (unitKey): a unit that means another thing by the word gets its own photo, or none.
 */
export function pictureFor(word: string, where?: string | null): string | null {
  const name = fileFor(word, where);
  return name ? `/deck-photos/${name}` : null;
}

const seenBy = new Map<string, Record<string, string>>();
/** The whole list as one unit sees it, for code that takes the plain word list (the speaking games' bank). */
export function picturesOf(where: string | null | undefined): Record<string, string> {
  const own = where ? UNIT_PICTURES[where] : undefined;
  if (!where || !own) return PICTURES;
  let made = seenBy.get(where);
  if (!made) {
    made = { ...PICTURES };
    for (const [word, file] of Object.entries(own)) { if (file) made[word] = file; else delete made[word]; }
    seenBy.set(where, made);
  }
  return made;
}

/**
 * Pictures for the words of a list that appear in a text, in the order they
 * appear, at most `max`: the "words you need" strip on a talk slide. Matches
 * whole words only, and a word's plural ("nests" for "nest"). `where` as in pictureFor.
 */
export function picturesIn(text: string, words: string[], max = 6, where?: string | null): { word: string; src: string }[] {
  const t = ` ${clean(text).replace(/[^a-z' -]/g, " ")} `;
  const found: { word: string; src: string; at: number }[] = [];
  const seen = new Set<string>();
  for (const word of words) {
    const w = clean(word);
    if (seen.has(w) || w.includes("/")) continue;
    const src = pictureFor(w, where);
    if (!src) continue;
    const forms = [w, `${w}s`, `${w}es`, w.endsWith("y") ? `${w.slice(0, -1)}ies` : ""].filter(Boolean);
    const at = Math.min(...forms.map((f) => { const i = t.indexOf(` ${f} `); return i < 0 ? Infinity : i; }));
    if (at === Infinity) continue;
    seen.add(w);
    found.push({ word: word.trim(), src, at });
  }
  return found.sort((a, b) => a.at - b.at).slice(0, max).map(({ word, src }) => ({ word, src }));
}

/* ------------------------------ Phase 2 item 2.3: OD1 3–4 Picture Story Strips */

export interface TalkStripItem {
  step: number;
  word: string;
  src: string;
}

/**
 * Verified concrete living/nonliving examples from Unit 17 (Unit 18's Big Question partner)
 * so Unit 18's timed talks also have a 3–4 real-photo strip (Unit 18 has only 2 own pictured words).
 */
const OD1_UNIT_STRIP_FALLBACK: Record<number, readonly string[]> = {
  18: ["plant", "statue", "bench", "fountain"],
};

const LONG_TALK_ROUTINES = new Set(["4-3-2", "retell", "task repeat"]);

/** True when a fluency slide is an Oxford Discover 1 timed talk (60/45/30 s retell / 4-3-2 / task repeat). */
export function isOd1TimedTalk(
  slide: { kind: string; routine?: string; rounds?: { seconds: number }[] },
  unit?: { curriculum: string; level: number; unit: number } | null,
): boolean {
  if (!unit || unit.curriculum !== "oxford-discover-2e" || unit.level !== 1) return false;
  if (slide.kind !== "fluency") return false;
  if (slide.routine && LONG_TALK_ROUTINES.has(slide.routine)) return true;
  const secs = (slide.rounds ?? []).map((r) => r.seconds);
  return secs.includes(60) && (secs.includes(45) || secs.includes(30));
}

/**
 * Build a numbered 3–4 real-photo storytelling strip for an OD1 timed talk slide.
 * Always uses verified photos via `pictureFor(word, where)` — zero emoji or unverified images.
 */
export function talkPictureStrip(
  slide: {
    chunks: string[];
    prompts?: string[];
    model?: { text: string };
    pictureStrip?: string[];
  },
  unitWords: readonly string[],
  unit?: { curriculum: string; level: number; unit: number } | null,
): TalkStripItem[] {
  const where = unit ? unitKey(unit) : null;
  const picked: { word: string; src: string }[] = [];
  const seen = new Set<string>();

  const push = (word: string, lookupWhere: string | null = where) => {
    if (picked.length >= 4) return;
    const w = word.trim();
    const k = clean(w);
    if (!k || seen.has(k) || k.includes("/")) return;
    const src = pictureFor(w, lookupWhere);
    if (!src) return;
    seen.add(k);
    picked.push({ word: w, src });
  };

  // 1. Explicit author-curated strip words first
  for (const w of slide.pictureStrip ?? []) push(w);

  // 2. Words from the talk's chunks, prompts & example model in narrative order
  if (picked.length < 4) {
    const text = [...slide.chunks, ...(slide.prompts ?? []), slide.model?.text ?? ""].join(" ");
    for (const item of picturesIn(text, [...unitWords], 4, where)) push(item.word);
  }

  // 3. Pad to 3–4 verified pictures using the unit's own pictured vocabulary
  if (picked.length < 3) {
    for (const w of unitWords) {
      if (picked.length >= 4) break;
      push(w);
    }
  }

  // 4. Partner-unit verified fallback for units with fewer than 3 pictured vocab words (OD1 U18)
  if (picked.length < 3 && unit?.curriculum === "oxford-discover-2e" && unit.level === 1) {
    for (const w of OD1_UNIT_STRIP_FALLBACK[unit.unit] ?? []) {
      if (picked.length >= 4) break;
      push(w, null);
    }
  }

  return picked.slice(0, 4).map((p, i) => ({ step: i + 1, word: p.word, src: p.src }));
}
