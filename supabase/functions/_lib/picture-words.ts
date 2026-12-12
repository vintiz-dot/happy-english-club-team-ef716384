/**
 * The words that have a real photo in public/deck-photos, for the review quiz of the youngest classes: a "listen"
 * or "match" question is kept only when every one of its words is here (lesson-report-draft.ts hasPicture).
 *
 * A COPY, written by a script: the lists themselves are src/content/speakWords/photos.ts and
 * src/lib/lessonDecks/pictures.ts (src/lib/lessonQuizPictures.ts pictureWords). After adding a photo there, run
 *   node scripts/quiz-picture-words.mjs
 * scripts/pgtest/quiz-floor.test.mjs fails while this file is behind.
 *
 * Imports nothing.
 */
export const PICTURE_WORDS: string[] = [
  "advertisement", "airplane", "airport", "ambulance", "angelfish", "ant", "apartment", "apple", "arm", "astronaut",
  "axe", "babies", "backpack", "baker", "ball", "ballet", "balloon", "banana", "baseball", "basketball", "bassoon",
  "bathtub", "beach", "beans", "bear", "bed", "bee", "beekeeper", "beetle", "bench", "berries", "bicycle",
  "big family", "bird", "black", "blocks", "blossom", "blue", "bluebird", "boa constrictor", "board game", "boat",
  "book", "bottle", "box", "bread", "broom", "brown", "bud", "build a snowman", "build a tree house", "bus", "bush",
  "butterfly", "cable car", "cafeteria", "cake", "camera", "camp", "candle", "candy", "canyon", "car", "carrot",
  "carrots", "carton", "cat", "cell phone", "cello", "chair", "chalk", "cheese", "chick", "chicken", "city",
  "clarinet", "classroom", "cliff", "climb", "clinic", "clock", "cloud", "clouds", "cloudy", "coast", "coffee",
  "collage", "color wheel", "colored pencils", "competition", "computer", "computer mouse", "concert", "conductor",
  "continent", "cook", "cookie", "coral", "cornfield", "couch", "cow", "crab", "crane", "crayon", "crescent",
  "cricket", "crossing guard", "crosswalk", "crowd", "crowded", "cry", "cup", "curry", "cycle", "cymbals",
  "department store", "desert", "desk", "diary", "direction", "diver", "djembe", "dog", "doll", "dolphin", "door",
  "doorbell", "doorknob", "dress", "drink hot chocolate", "drought", "drugstore", "drum", "duck", "eagle", "ear",
  "eat ice cream", "ecosystem", "egg", "eggs", "electricity", "elephant", "elevator", "eraser", "erupt", "escalator",
  "evening", "eye", "eyeglasses", "factory", "fall", "family", "farmer", "father", "feathers", "field", "fire engine",
  "fireworks", "fish", "fishing", "flow", "flower", "flute", "fly a kite", "fog", "folk dance", "food", "foot",
  "forehead", "fountain", "freeze", "freezer", "friend", "frog", "fruit", "fur", "garden", "gardener", "gift",
  "gills", "gingerbread", "giraffe", "glass", "glassblower", "globe", "glue", "go to bed", "go to the beach", "goat",
  "goggles", "goldfish", "golf", "grapes", "grass", "grasshopper", "green", "hail", "hamster", "hand", "harvest",
  "hat", "headache", "headphones", "helicopter", "hike", "hive", "hockey", "honeybee", "horse", "hospital", "hotel",
  "house", "hummingbird", "humpback whale", "ice", "ice cream", "ice pop", "ice skating", "icicle", "instruments",
  "island", "jacket", "jar", "jellyfish", "juice", "jump", "junk food", "kangaroo", "katydid", "kelp", "kettle",
  "key", "kilometer", "kitchen", "kite", "kitten", "ladybug", "lake", "lamp", "landfill", "laptop", "leaf",
  "leafy sea dragon", "leaves", "leg", "lemon", "letter", "library", "lifeguard", "light bulb", "lightning", "lion",
  "liquid", "living room", "make apple pie", "markers", "market", "measurement", "medicine", "meter", "milk", "money",
  "monkey", "monsoon", "moon", "mosaic", "mother", "motorcycle", "mountain", "mouse", "movie theater", "mural",
  "museum", "musician", "natural gas", "neighborhood", "nest", "news", "night", "noodles", "nose", "ocean", "octopus",
  "oil", "oil painting", "onions", "orange", "orange juice", "orangutan", "orbit", "orchard", "orchestra", "origami",
  "otter", "oval", "pants", "paper", "parade", "park", "passport", "pasta", "pen", "pencil", "penguin", "pet",
  "petals", "phone", "pig", "pink", "pins", "pitcher", "pizza", "planet", "plant", "plant flowers", "plastic bags",
  "plow", "police officer", "pollution", "pond", "popcorn", "pot", "potatoes", "power plant", "primary colors",
  "puppet show", "purple", "puzzle", "rabbit", "race", "radio", "rag doll", "rain", "rainbow", "raincoat",
  "rainforest", "rainy", "raisin", "raking leaves", "red", "rescue", "rice", "ride a bicycle", "ride a horse",
  "river", "robin", "robot", "rock", "root", "roots", "rose", "ruler", "rural area", "sail", "sailboat", "salad",
  "salt", "sandwich", "sausages", "scales", "scientist", "scissors", "screw", "sculpture", "seal", "seashell",
  "seaweed", "secondary colors", "seed", "seeds", "sheep", "shelf", "shirt", "shoes", "shopping", "shopping cart",
  "shopping mall", "shore", "shorts", "sing", "ski", "skirt", "sledding", "sleep", "slide", "smoke", "snake",
  "snare drum", "sneakers", "sneezing", "snow", "snowflakes", "snowman", "snowy", "soccer", "socks", "soda", "soil",
  "soup", "spider", "spiral", "spoon", "spring", "sprout", "squirrel", "stapler", "starfish", "statue", "stickers",
  "stone", "store", "storm", "stream", "street", "suburb", "subway", "sugar", "suitcase", "sunflower", "sunlight",
  "supermarket", "surf", "surgeon", "swim", "swimming pool", "t-shirt", "table", "tablet", "take a nap",
  "take pictures", "tea", "teacher", "teddy bear", "teeth", "temperature", "tennis", "thermometer", "throw", "tiger",
  "timpani", "tissues", "tomato", "tortoise", "town", "traffic jam", "traffic light", "train", "trash", "tree",
  "tree hollow", "triangle", "trombone", "truck", "truck driver", "trumpet", "tuba", "turtle", "umbrella",
  "university", "urban area", "vase", "vegetables", "vines", "violin", "volcano", "volunteer", "warn", "wash",
  "washcloth", "watch", "watercolors", "waterfall", "waves", "wedge", "wetland", "white", "wind farm", "wind turbine",
  "windmill", "window", "wings", "winner", "winter", "wolf", "wood", "woods", "world", "worm", "yawn", "yellow",
  "zebra", "zoo",
];
