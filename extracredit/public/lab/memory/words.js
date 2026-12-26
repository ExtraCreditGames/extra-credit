// Memory practice word bank: common, concrete English nouns of 4 to 8 letters, singular and lowercase,
// each in one clear category. The category is shown as the hint ("An animal") in the "With a hint" format.
// Left out: names, anything upsetting or rude, words with more than one clear category (marble, robot),
// words that differ between US and UK English (truck, sweater, cookie, wrench, eraser), and words tied
// to one era (cassette), and every word from a clinical memory test's own list, so no day can look like
// one: the Memory Alteration Test (cherry, axe, elephant, piano, green, and the suggested hammer and yellow)
// and the six Mini-Cog versions (banana, sunrise, chair, leader, season, table, village, kitchen, baby, river,
// nation, finger, captain, garden, picture, daughter, heaven, mountain). Rare or abstract words were also
// screened out offline against published frequency and concreteness norms; none of those values are stored here.
// Public on purpose: the words are not secret. Each day's five words come from five different
// categories, and the grid's other twenty come from the remaining categories (see play.js).
export const CATEGORIES = {
  'an animal': ['bear', 'beaver', 'camel', 'deer', 'donkey', 'giraffe', 'goat', 'hamster', 'horse', 'kitten', 'koala',
    'lion', 'lizard', 'monkey', 'otter', 'panda', 'rabbit', 'sheep', 'squirrel', 'tiger', 'turtle', 'wolf', 'zebra',
    'frog', 'puppy', 'kangaroo', 'gorilla', 'raccoon', 'leopard', 'cheetah', 'hippo', 'rhino'],
  'a bird': ['duck', 'eagle', 'goose', 'parrot', 'penguin', 'swan', 'crow', 'pigeon', 'sparrow', 'hawk', 'ostrich',
    'peacock', 'flamingo', 'pelican', 'seagull'],
  'a sea animal': ['crab', 'dolphin', 'lobster', 'octopus', 'whale', 'walrus', 'shark', 'starfish', 'oyster', 'squid', 'clam'],
  'a fruit': ['apple', 'grape', 'lemon', 'lime', 'melon', 'peach', 'pear', 'plum', 'mango',
    'coconut', 'apricot'],
  'a vegetable': ['carrot', 'celery', 'onion', 'potato', 'garlic', 'lettuce', 'cabbage', 'broccoli', 'spinach',
    'radish', 'cucumber'],
  'a meal': ['soup', 'salad', 'pizza', 'pasta', 'sandwich', 'burger', 'taco', 'stew', 'curry', 'burrito', 'sushi'],
  'a musical instrument': ['banjo', 'cello', 'drum', 'flute', 'guitar', 'harp', 'trumpet', 'violin', 'tuba',
    'clarinet', 'trombone', 'ukulele'],
  'a tool': ['drill', 'shovel', 'rake', 'chisel', 'mallet', 'crowbar', 'hatchet'],
  'a piece of furniture': ['sofa', 'desk', 'shelf', 'bench', 'stool', 'cabinet', 'bookcase', 'armchair'],
  'a piece of clothing': ['shirt', 'skirt', 'dress', 'jacket', 'coat', 'scarf', 'sock', 'glove', 'mitten', 'jeans',
    'blouse', 'apron', 'raincoat'],
  'a vehicle': ['bicycle', 'boat', 'canoe', 'ship', 'train', 'taxi', 'plane', 'tractor', 'wagon', 'scooter', 'ferry',
    'kayak', 'yacht', 'raft'],
  'a building': ['castle', 'barn', 'cabin', 'hotel', 'library', 'museum', 'school', 'tower', 'palace', 'cottage',
    'stadium', 'factory', 'airport', 'mansion', 'house'],
  'a place in nature': ['beach', 'desert', 'forest', 'island', 'lake', 'meadow', 'ocean', 'valley',
    'pond', 'hill', 'canyon', 'cave', 'jungle', 'volcano', 'swamp', 'glacier'],
  'a tree': ['birch', 'cedar', 'maple', 'pine', 'willow', 'redwood'],
  'a flower': ['tulip', 'lilac', 'orchid', 'lotus', 'poppy'],
  'an appliance': ['toaster', 'blender', 'oven', 'stove', 'fridge', 'freezer', 'kettle', 'mixer', 'heater', 'dryer'],
  'a kitchen utensil': ['spoon', 'fork', 'ladle', 'whisk', 'spatula'],
  'a school supply': ['pencil', 'crayon', 'marker', 'ruler', 'glue', 'folder', 'notebook', 'chalk', 'stapler', 'binder'],
  'a toy': ['ball', 'balloon', 'doll', 'kite', 'puzzle', 'puppet'],
  'a kind of weather': ['rain', 'snow', 'storm', 'hail', 'thunder', 'tornado', 'blizzard', 'drizzle', 'frost'],
  'something in the sky': ['moon', 'star', 'comet', 'planet', 'cloud', 'rainbow', 'meteor'],
  'a job': ['teacher', 'farmer', 'pilot', 'baker', 'sailor', 'painter', 'singer', 'dancer', 'chef', 'dentist',
    'plumber', 'mechanic', 'author', 'artist', 'nurse', 'doctor'],
  'a container': ['basket', 'bucket', 'bottle', 'barrel', 'crate', 'suitcase', 'vase', 'carton', 'pouch'],
};

export const BANK = Object.values(CATEGORIES).flat();
// word -> its category, e.g. CATEGORY.tiger === 'an animal'
export const CATEGORY = Object.fromEntries(Object.entries(CATEGORIES).flatMap(([c, words]) => words.map(w => [w, c])));
