// Starter curriculum offered to a school that turns on Montessori mode (PRD F2.4).
//
// Lesson names are the common, generic names of Montessori materials and activities. Every family
// description below was written for KidHub in plain language; nothing is copied from a training
// album (those are proprietary; see PRD-MONTESSORI §13). Schools are expected to edit, reorder, hide
// and add lessons to match their own albums, or import their own list.
import type { ProgramLevel } from '../domain/montessori.ts';

export interface StarterLesson { name: string; subarea?: string; family: string }
export interface StarterArea { name: string; lessons: StarterLesson[] }

const PRIMARY: StarterArea[] = [
  { name: 'Practical Life', lessons: [
    { subarea: 'Preliminary', name: 'Carrying a tray', family: 'Moving a tray with care, a first step toward independence in the classroom.' },
    { subarea: 'Preliminary', name: 'Rolling and unrolling a work mat', family: 'Preparing a personal workspace on the floor and putting it away.' },
    { subarea: 'Preliminary', name: 'Pouring dry materials', family: 'Pouring beans or rice between two jugs, building a steady hand and focus.' },
    { subarea: 'Preliminary', name: 'Pouring water', family: 'Pouring water between jugs without spilling, and wiping up if it happens.' },
    { subarea: 'Preliminary', name: 'Spooning', family: 'Moving small objects with a spoon, strengthening the hand for later writing.' },
    { subarea: 'Care of self', name: 'Dressing frames', family: 'Practicing buttons, zips, snaps and bows on a frame before doing them on clothes.' },
    { subarea: 'Care of self', name: 'Hand washing', family: 'A full, careful sequence for washing and drying hands independently.' },
    { subarea: 'Care of the environment', name: 'Table washing', family: 'Washing a small table step by step, a long, satisfying task with a clear order.' },
    { subarea: 'Care of the environment', name: 'Plant care', family: 'Watering and caring for classroom plants.' },
    { subarea: 'Care of the environment', name: 'Food preparation', family: 'Simple food tasks such as peeling or slicing a banana with child-safe tools.' },
  ] },
  { name: 'Grace and Courtesy', lessons: [
    { name: 'Greeting a friend', family: 'How to say hello and make someone feel welcome.' },
    { name: 'Interrupting politely', family: 'Waiting for a pause, or resting a hand on a shoulder, before speaking.' },
    { name: 'Offering help and saying no thank you', family: 'Ways to offer help, and to accept or decline it kindly.' },
    { name: 'Walking around a work mat', family: 'Respecting another child’s workspace while moving around the room.' },
    { name: 'Pushing in a chair', family: 'Small habits that keep the classroom calm and safe for everyone.' },
  ] },
  { name: 'Sensorial', lessons: [
    { subarea: 'Visual', name: 'Knobbed cylinders', family: 'Fitting cylinders into matching holes by size, refining the eye and the pincer grip.' },
    { subarea: 'Visual', name: 'Pink Tower', family: 'Ten pink cubes built from largest to smallest, a hands-on sense of size.' },
    { subarea: 'Visual', name: 'Brown Stair', family: 'Ten brown prisms arranged from thickest to thinnest.' },
    { subarea: 'Visual', name: 'Red Rods', family: 'Ten red rods arranged by length, an early foundation for measuring.' },
    { subarea: 'Visual', name: 'Color tablets', family: 'Matching and grading colors, from pairs to shades of the same color.' },
    { subarea: 'Visual', name: 'Geometric cabinet', family: 'Tracing and naming flat shapes such as circles, triangles and polygons.' },
    { subarea: 'Tactile', name: 'Touch boards and fabrics', family: 'Feeling rough and smooth surfaces and matching fabrics by touch.' },
    { subarea: 'Auditory', name: 'Sound cylinders', family: 'Matching and grading sounds made by shaking closed cylinders.' },
    { subarea: 'Other senses', name: 'Smelling bottles', family: 'Matching pairs of scents.' },
    { subarea: 'Other senses', name: 'Mystery bag', family: 'Identifying familiar objects by touch alone.' },
  ] },
  { name: 'Language', lessons: [
    { subarea: 'Oral language', name: 'Vocabulary cards', family: 'Naming real objects and pictures to grow the child’s vocabulary.' },
    { subarea: 'Oral language', name: 'I Spy (sound games)', family: 'A game for hearing the first, last and middle sounds in words.' },
    { subarea: 'Writing', name: 'Metal insets', family: 'Tracing and shading shapes to build pencil control for writing.' },
    { subarea: 'Writing', name: 'Sandpaper letters', family: 'Tracing textured letters while saying their sounds.' },
    { subarea: 'Writing', name: 'Moveable alphabet', family: 'Building words from loose letters before the hand is ready to write them.' },
    { subarea: 'Reading', name: 'Object boxes (phonetic)', family: 'Matching small objects to their written names, an early step in reading.' },
    { subarea: 'Reading', name: 'Phonetic reading cards', family: 'Reading short words that sound the way they’re spelled.' },
    { subarea: 'Reading', name: 'Phonogram work', family: 'Letter pairs that make one sound, such as sh, ch and ee.' },
    { subarea: 'Reading', name: 'Puzzle words', family: 'Common words that can’t be sounded out, learned by sight.' },
    { subarea: 'Grammar', name: 'Function of words: the noun', family: 'Games that show what nouns are and what they do in a sentence.' },
  ] },
  { name: 'Mathematics', lessons: [
    { subarea: 'Numbers to 10', name: 'Number rods', family: 'Rods of increasing length that connect a number’s name to its quantity.' },
    { subarea: 'Numbers to 10', name: 'Sandpaper numerals', family: 'Tracing textured numerals while saying their names.' },
    { subarea: 'Numbers to 10', name: 'Spindle boxes', family: 'Counting out loose spindles, including the idea of zero.' },
    { subarea: 'Numbers to 10', name: 'Cards and counters', family: 'Laying out counters for each numeral, and noticing odd and even.' },
    { subarea: 'Decimal system', name: 'Golden beads: introduction', family: 'Golden beads that show units, tens, hundreds and thousands you can hold.' },
    { subarea: 'Decimal system', name: 'Golden beads: formation of numbers', family: 'Building large numbers with beads and matching them to number cards.' },
    { subarea: 'Decimal system', name: 'Golden beads: addition', family: 'Adding big numbers with beads, including exchanging ten units for a ten.' },
    { subarea: 'Teens and tens', name: 'Teen boards', family: 'Naming the numbers 11 to 19 with beads and boards.' },
    { subarea: 'Teens and tens', name: 'Ten boards', family: 'Counting by tens to 100.' },
    { subarea: 'Linear counting', name: 'Hundred board', family: 'Placing tiles 1 to 100 in order.' },
    { subarea: 'Memorization', name: 'Addition strip board', family: 'Exploring addition facts with colored strips.' },
    { subarea: 'Memorization', name: 'Bead stair', family: 'Colored bead bars for the quantities 1 to 9.' },
  ] },
  { name: 'Cultural', lessons: [
    { subarea: 'Geography', name: 'Sandpaper globe', family: 'A globe that shows land as rough and water as smooth.' },
    { subarea: 'Geography', name: 'Puzzle maps', family: 'Wooden map puzzles of the world and the continents.' },
    { subarea: 'Geography', name: 'Land and water forms', family: 'Islands, lakes and other forms made with water and trays.' },
    { subarea: 'Science', name: 'Sink and float', family: 'Predicting and testing which objects sink or float.' },
    { subarea: 'Science', name: 'Magnetic and non-magnetic', family: 'Sorting objects by whether a magnet picks them up.' },
    { subarea: 'Botany', name: 'Parts of a plant', family: 'Naming the parts of a plant with puzzles and real plants.' },
    { subarea: 'Zoology', name: 'Living and non-living', family: 'Sorting pictures and objects into living and non-living.' },
    { subarea: 'Zoology', name: 'Parts of an animal', family: 'Naming the parts of familiar animals with puzzles and cards.' },
    { subarea: 'History and time', name: 'Calendar and the seasons', family: 'Days of the week, months and seasons through the year.' },
    { subarea: 'Art and music', name: 'Bells', family: 'Matching and ordering tuned bells by pitch.' },
  ] },
];

const TODDLER: StarterArea[] = [
  { name: 'Care of Self', lessons: [
    { name: 'Hand washing', family: 'Washing and drying hands with help at first, then independently.' },
    { name: 'Putting on shoes', family: 'Practicing shoes, socks and coat, a big step toward independence.' },
    { name: 'Toileting learning', family: 'Building the routine of using the toilet, at the child’s own pace.' },
    { name: 'Nose wiping', family: 'Fetching a tissue and wiping one’s own nose.' },
  ] },
  { name: 'Care of the Environment', lessons: [
    { name: 'Wiping a table', family: 'Wiping up after snack with a small cloth.' },
    { name: 'Sweeping', family: 'Using a child-sized broom and dustpan.' },
    { name: 'Watering plants', family: 'Caring for classroom plants with a small watering can.' },
  ] },
  { name: 'Movement and Eye-Hand', lessons: [
    { name: 'Object permanence box', family: 'Dropping a ball through a hole and watching it reappear.' },
    { name: 'Posting and peg work', family: 'Fitting objects through openings, refining the grasp.' },
    { name: 'Threading large beads', family: 'Threading big beads onto a cord.' },
    { name: 'Opening and closing containers', family: 'Practicing lids, boxes and jars of different kinds.' },
  ] },
  { name: 'Language', lessons: [
    { name: 'Objects and names', family: 'Naming real objects from the child’s everyday life.' },
    { name: 'Matching object to picture', family: 'Pairing a real object with its picture.' },
    { name: 'Books and songs', family: 'Reading together and singing to grow language.' },
  ] },
  { name: 'Art and Music', lessons: [
    { name: 'Crayons and chalk', family: 'Making marks with large crayons or chalk.' },
    { name: 'Musical instruments', family: 'Exploring rhythm with simple instruments.' },
  ] },
];

// Nido (birth to walking, about 0–15 months): the areas follow how infant guides usually record development.
const NIDO: StarterArea[] = [
  { name: 'Movement', lessons: [
    { name: 'Movement mat', family: 'Free time on a low mat to stretch, roll and reach, with a mirror nearby.' },
    { name: 'Rolling over', family: 'Rolling from back to tummy and back again, in the baby’s own time.' },
    { name: 'Reaching and grasping', family: 'Reaching for and holding rattles and simple grasping toys.' },
    { name: 'Sitting', family: 'Sitting up without help, reached on their own rather than propped.' },
    { name: 'Crawling', family: 'Moving across the floor to reach something interesting.' },
    { name: 'Pulling to stand', family: 'Pulling up on a low bar or sturdy furniture.' },
    { name: 'Walking with the push cart', family: 'First steps behind a weighted push cart.' },
  ] },
  { name: 'Visual and Hand', lessons: [
    { name: 'Black-and-white mobile', family: 'A high-contrast mobile for the youngest babies to focus on.' },
    { name: 'Interlocking discs', family: 'Holding, turning and mouthing two linked discs.' },
    { name: 'Egg in a cup', family: 'Lifting a wooden egg out of a cup and putting it back.' },
    { name: 'Ball tracker', family: 'Watching a ball roll down a ramp, then making it roll.' },
    { name: 'Pulling a ribbon', family: 'Pulling a ribbon or scarf out of a container.' },
  ] },
  { name: 'Language', lessons: [
    { name: 'Talking during care', family: 'Describing what we are doing during feeding, changing and dressing.' },
    { name: 'Songs and rhymes', family: 'Hearing the same songs and rhymes every day.' },
    { name: 'Baskets of real objects', family: 'Exploring a small basket of everyday objects while hearing their names.' },
    { name: 'Picture books', family: 'Looking at simple books with clear, realistic pictures.' },
  ] },
  { name: 'Care of Self', lessons: [
    { name: 'Weaning table', family: 'Eating at a small table and chair with a real cup and spoon.' },
    { name: 'Drinking from a small glass', family: 'Practicing with a tiny glass, a little water at a time.' },
    { name: 'Helping with dressing', family: 'Pushing an arm through a sleeve, lifting a foot for a sock.' },
    { name: 'Toileting learning', family: 'The first steps toward using the toilet, such as being changed standing up.' },
  ] },
];

const STARTERS: Partial<Record<ProgramLevel, StarterArea[]>> = { nido: NIDO, toddler: TODDLER, primary: PRIMARY };

export const starterLevels = () => Object.keys(STARTERS) as ProgramLevel[];
export const starterFor = (level: ProgramLevel): StarterArea[] => STARTERS[level] ?? [];

/**
 * Typical ages (months), a "try at home" idea for families, and prerequisites (lesson names in the same
 * level) for some starter lessons. Ages are a rough guide, not a schedule; ideas were written for KidHub.
 */
export interface StarterDetail { ages?: [number, number]; home?: string; after?: string[] }
export const STARTER_DETAILS: Partial<Record<ProgramLevel, Record<string, StarterDetail>>> = {
  primary: {
    'Carrying a tray': { ages: [30, 42], home: 'Let your child carry something unbreakable to the table on a small tray.' },
    'Pouring dry materials': { ages: [30, 48], home: 'Give a small jug of dry rice or pasta to pour between two bowls.' },
    'Pouring water': { ages: [36, 54], home: 'A small jug at mealtimes so your child can pour their own water. Keep a cloth nearby.', after: ['Pouring dry materials'] },
    'Spooning': { ages: [30, 48], home: 'Moving dry beans between bowls with a spoon is a great quiet activity.' },
    'Dressing frames': { ages: [36, 60], home: 'Give extra time in the morning to do their own buttons or zip.' },
    'Hand washing': { ages: [30, 48], home: 'A step stool at the sink so they can wash hands without help.' },
    'Table washing': { ages: [42, 72], after: ['Pouring water'] },
    'Food preparation': { ages: [36, 72], home: 'Invite your child to peel a banana or clementine for the family.' },
    'Greeting a friend': { ages: [30, 72], home: 'Practice greetings at the door when visitors arrive.' },
    'Knobbed cylinders': { ages: [30, 48] },
    'Pink Tower': { ages: [30, 48], home: 'Stacking cups or boxes from biggest to smallest.' },
    'Brown Stair': { ages: [36, 54], after: ['Pink Tower'] },
    'Red Rods': { ages: [36, 54] },
    'Color tablets': { ages: [36, 60], home: 'Name colours together on a walk, then look for "lighter" and "darker" shades.' },
    'Sound cylinders': { ages: [36, 60] },
    'I Spy (sound games)': { ages: [30, 54], home: 'Play I Spy with first sounds: "I spy something that starts with mmm".' },
    'Sandpaper letters': { ages: [36, 60], home: 'Trace letters in a tray of salt or sand with one finger.', after: ['I Spy (sound games)'] },
    'Metal insets': { ages: [42, 66], after: ['Knobbed cylinders'] },
    'Moveable alphabet': { ages: [48, 72], home: 'Ask your child to tell you the sounds in a short word, like "cat".', after: ['Sandpaper letters'] },
    'Phonetic reading cards': { ages: [54, 78], after: ['Moveable alphabet'] },
    'Number rods': { ages: [42, 60], home: 'Count real things together: steps, spoons, buttons.', after: ['Red Rods'] },
    'Sandpaper numerals': { ages: [42, 60], after: ['Number rods'] },
    'Spindle boxes': { ages: [48, 66], after: ['Number rods', 'Sandpaper numerals'] },
    'Cards and counters': { ages: [48, 72], home: 'Spot odd and even numbers on house doors on your street.', after: ['Spindle boxes'] },
    'Golden beads: introduction': { ages: [48, 72], after: ['Cards and counters'] },
    'Golden beads: formation of numbers': { ages: [54, 72], after: ['Golden beads: introduction'] },
    'Golden beads: addition': { ages: [54, 78], after: ['Golden beads: formation of numbers'] },
    'Teen boards': { ages: [54, 72], after: ['Cards and counters'] },
    'Ten boards': { ages: [54, 78], after: ['Teen boards'] },
    'Puzzle maps': { ages: [42, 72], home: 'Find where family members live on a map or globe.', after: ['Sandpaper globe'] },
    'Sink and float': { ages: [36, 60], home: 'Guess, then test, which bath toys sink or float.' },
    'Parts of a plant': { ages: [42, 72], home: 'Look at the roots, stem and leaves of a weed pulled from the garden.' },
  },
  toddler: {
    'Hand washing': { ages: [15, 36], home: 'A step stool and a small towel within reach.' },
    'Putting on shoes': { ages: [18, 36], home: 'Velcro shoes and a low place to sit by the door.' },
    'Wiping a table': { ages: [15, 36], home: 'A small cloth they can use to help after meals.' },
    'Object permanence box': { ages: [8, 18] },
    'Posting and peg work': { ages: [12, 24], after: ['Object permanence box'] },
    'Threading large beads': { ages: [20, 36], after: ['Posting and peg work'] },
  },
};
