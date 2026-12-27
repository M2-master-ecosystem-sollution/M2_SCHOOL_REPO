/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Component: M2 Alpha Library Engine (MOD-13)
 * Accessible to ALL roles including Super Admin.
 * Provides Nursery, Primary, and Secondary syllabus textbooks, structured lessons,
 * search & filtering, chapter reading progress, bookmarks, and book publishing.
 */

import { SecurityAuditEngine } from './audit-engine';
import { UniversalConnectivityDriverEngine } from './connectivity-driver';
import { VisibilityEngine } from './visibility-engine';
import {
  LibraryAiBookRecommendation,
  LibraryBookChapter,
  LibraryBookRecord,
  LibraryLevel,
  LibraryMissingBookRequest,
  LibraryReadingProgress,
  TenantId,
  UserSession,
} from './types';

const BOOKS_STORAGE_KEY = 'm2_alpha_library_books_v1';
const PROGRESS_STORAGE_KEY = 'm2_alpha_library_progress_v1';
const REQUESTS_STORAGE_KEY = 'm2_alpha_library_requests_v1';

const BUILTIN_SYLLABUS_BOOKS: LibraryBookRecord[] = [
  // ================= NURSERY SYLLABUS =================
  {
    id: 'LIB-NUR-001',
    title: 'Alpha Phonics & First Letters',
    subtitle: 'Sound Blending, Tracing & Picture Vocabulary',
    level: 'nursery',
    classRange: 'Nursery 1 - Nursery 2',
    subject: 'English Literacy',
    syllabusCode: 'NERDC-NUR-ENG-101',
    author: 'M2 Early Years Curriculum Board',
    edition: '2026 Revised Syllabus',
    accentGradient: 'from-rose-600 via-pink-600 to-orange-500',
    badgeColor: 'bg-rose-950/80 text-rose-300 border-rose-400/50',
    description:
      'Foundational phonemic awareness textbook guiding Nursery learners from letter sounds (A–Z) to two- and three-letter CVC word blending through rhymes and visual prompts.',
    createdAt: '2026-01-10T08:00:00Z',
    chapters: [
      {
        id: 'nur-001-ch1',
        chapterNumber: 1,
        title: 'Unit 1: Letter Sounds A to G',
        estimatedMinutes: 8,
        learningObjectives: [
          'Recognize capital and lowercase letters Aa to Gg.',
          'Pronounce short vowel /a/ and /e/ clearly with everyday objects.',
          'Blend starter sounds into simple picture words like ant, ball, and cat.',
        ],
        content: [
          'Welcome to Unit 1 of Alpha Phonics. Every spoken word is built from clear sounds. Say each letter sound slowly while tracing its shape in the air with your finger.',
          'Aa says /a/ as in Apple and Ant. Bb says /b/ as in Ball and Book. Cc says /k/ as in Cat and Cup. Dd says /d/ as in Drum and Duck.',
          'Ee says /e/ as in Egg and Elephant. Ff says /f/ as in Fish and Fan. Gg says /g/ as in Goat and Gate.',
          'Class Activity: Point to three items around the classroom or home whose names begin with /b/, /c/, or /f/, and repeat their beginning sounds three times.',
        ],
        keyTakeaway: 'Letters have shapes we write and sounds we hear at the start of words.',
      },
      {
        id: 'nur-001-ch2',
        chapterNumber: 2,
        title: 'Unit 2: Blending CVC Words (at, an, in)',
        estimatedMinutes: 10,
        learningObjectives: [
          'Combine consonant + vowel + consonant sounds smoothly.',
          'Read six sight-ready words: cat, mat, pan, man, pin, tin.',
        ],
        content: [
          'Once you know letter sounds, push them gently together like train carriages to make whole words.',
          'Word Family -at: /c/ + /a/ + /t/ = cat. /m/ + /a/ + /t/ = mat. /h/ + /a/ + /t/ = hat. /s/ + /a/ + /t/ = sat.',
          'Word Family -an and -in: /p/ + /a/ + /n/ = pan. /f/ + /a/ + /n/ = fan. /p/ + /i/ + /n/ = pin. /w/ + /i/ + /n/ = win.',
          'Read Aloud Sentence: "A fat cat sat on a mat." Pause between words and clap once on each rhyming word.',
        ],
        keyTakeaway: 'Changing only the first letter in a word family unlocks dozens of new words.',
      },
    ],
  },
  {
    id: 'LIB-NUR-002',
    title: 'Number Play & Counting 1 to 50',
    subtitle: 'Shapes, Colors & Early Numeracy',
    level: 'nursery',
    classRange: 'Nursery 1 - KG',
    subject: 'Mathematics',
    syllabusCode: 'NERDC-NUR-MTH-102',
    author: 'M2 Early Years Curriculum Board',
    edition: '2026 Revised Syllabus',
    accentGradient: 'from-amber-500 via-orange-500 to-yellow-500',
    badgeColor: 'bg-amber-950/80 text-amber-300 border-amber-400/50',
    description:
      'Playful nursery number sense guide covering counting from 1 to 50, matching numerals to objects, basic 2D shapes, and simple picture addition.',
    createdAt: '2026-01-12T08:00:00Z',
    chapters: [
      {
        id: 'nur-002-ch1',
        chapterNumber: 1,
        title: 'Unit 1: Counting Objects 1 to 20',
        estimatedMinutes: 9,
        learningObjectives: [
          'Count aloud in sequence from 1 to 20 without skipping numbers.',
          'Match written numerals 1–10 with finger and counter groups.',
        ],
        content: [
          'Numbers tell us how many things are in a group. Touch one counter at a time as you count: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10.',
          'Teen Numbers (11 to 20): 11 is ten and one more; 12 is ten and two more; keep stepping up through 13, 14, 15, 16, 17, 18, 19, and 20.',
          'Counting Rhyme: "One, two, buckle my shoe; three, four, knock on the door; five, six, pick up sticks; seven, eight, lay them straight; nine, ten, start again!"',
        ],
        keyTakeaway: 'Count one object per number word to find the exact total.',
      },
      {
        id: 'nur-002-ch2',
        chapterNumber: 2,
        title: 'Unit 2: Circles, Squares & Triangles',
        estimatedMinutes: 8,
        learningObjectives: [
          'Identify circle, square, triangle, and rectangle by their sides and corners.',
          'Sort objects by shape and primary color.',
        ],
        content: [
          'Shapes are everywhere around our school. A Circle is completely round like a wheel or clock with zero corners.',
          'A Square has 4 equal straight sides and 4 square corners like a window tile. A Triangle has 3 straight sides and 3 corners like a roof peak.',
          'A Rectangle has 2 long sides and 2 short sides like a classroom door or book cover.',
        ],
        keyTakeaway: 'Counting straight sides and corners helps us name every shape.',
      },
    ],
  },
  {
    id: 'LIB-NUR-003',
    title: 'My World, Habits & Nature Rhymes',
    subtitle: 'Personal Hygiene, Safety & Living Things',
    level: 'nursery',
    classRange: 'Nursery 2 - KG',
    subject: 'Discovery & Social Habits',
    syllabusCode: 'NERDC-NUR-SOC-103',
    author: 'M2 Early Years Curriculum Board',
    edition: '2026 Revised Syllabus',
    accentGradient: 'from-emerald-500 via-teal-500 to-cyan-500',
    badgeColor: 'bg-emerald-950/80 text-emerald-300 border-emerald-400/50',
    description:
      'Early discovery reader introducing good manners, body cleanliness, healthy fruits, weather awareness, and gentle care for plants and animals.',
    createdAt: '2026-01-14T08:00:00Z',
    chapters: [
      {
        id: 'nur-003-ch1',
        chapterNumber: 1,
        title: 'Unit 1: Clean Hands & Magic Words',
        estimatedMinutes: 7,
        learningObjectives: [
          'Practice washing hands before meals and after play.',
          'Use polite greetings and "Please", "Thank you", and "Excuse me".',
        ],
        content: [
          'Healthy children wash their hands with clean water and soap before eating and after using the toilet. Brush teeth morning and night for a bright smile.',
          'Magic Words make our classroom happy: say "Good morning" when arriving, "Please" when asking, "Thank you" when receiving, and "Sorry" if you bump a friend.',
        ],
        keyTakeaway: 'Clean habits keep our bodies strong and polite words keep friendships bright.',
      },
    ],
  },
  {
    id: 'LIB-NUR-004',
    title: 'English Pre-Writing, Tracing & Sight Reading',
    subtitle: 'Pencil Control, Stroke Patterns & First Written Words',
    level: 'nursery',
    classRange: 'Nursery 1 - KG',
    subject: 'English Reading & Writing',
    syllabusCode: 'NERDC-NUR-ERW-104',
    author: 'M2 Early Literacy Directorate',
    edition: '2026 Revised Syllabus',
    accentGradient: 'from-sky-500 via-blue-500 to-indigo-500',
    badgeColor: 'bg-sky-950/80 text-sky-300 border-sky-400/50',
    description:
      'Step-by-step Nursery English reading and handwriting workbook teaching vertical/curved strokes, neat uppercase & lowercase letter formation, and three-letter sight reading.',
    createdAt: '2026-01-15T08:00:00Z',
    chapters: [
      {
        id: 'nur-004-ch1',
        chapterNumber: 1,
        title: 'Unit 1: Writing Strokes & Tracing Letters Aa–Mm',
        estimatedMinutes: 9,
        learningObjectives: [
          'Hold a pencil comfortably using the tripod grip.',
          'Draw straight lines, zigzags, circles, and curves from top to bottom.',
          'Trace and copy uppercase and lowercase letters Aa through Mm.',
        ],
        content: [
          'Good English handwriting starts with calm control. Rest your arm gently on the desk and hold the pencil lightly near the sharpened tip.',
          'Practice the four basic writing strokes: Standing Stick (|), Sleeping Line (—), Slant Line (/ \\), and Bouncing Curve (C O). Every English letter is built by joining these four shapes.',
          'Letter Copying Drill: Trace A, a, B, b, C, c, D, d slowly inside ruled guide lines, speaking each letter name and sound aloud as your pencil moves.',
        ],
        keyTakeaway: 'Neat writing begins at the top line and connects simple sticks and curves smoothly.',
      },
      {
        id: 'nur-004-ch2',
        chapterNumber: 2,
        title: 'Unit 2: Sight Reading & Copying First English Words',
        estimatedMinutes: 10,
        learningObjectives: [
          'Read common classroom sight words: I, am, a, the, is, on, book, pen.',
          'Copy two-word and three-word English phrases with clear finger spacing.',
        ],
        content: [
          'Finger Spacing Rule: Leave one pinky-finger space between written words so your sentences stay easy to read.',
          'Read and Copy Practice: "I am glad." | "A red cup." | "The cat is on a mat." | "My blue book." Trace first, then write independently on clean ruled lines.',
        ],
        keyTakeaway: 'Clear finger spaces turn copied words into readable English sentences.',
      },
    ],
  },
  {
    id: 'LIB-NUR-005',
    title: 'Hausa Alphabet (Baƙaƙe & Wasula) & First Syllables',
    subtitle: 'Learning to Read and Write Early Hausa Letters & Words',
    level: 'nursery',
    classRange: 'Nursery 1 - KG',
    subject: 'Hausa Reading & Writing',
    syllabusCode: 'NERDC-NUR-HAU-105',
    author: 'M2 Hausa Language Board',
    edition: '2026 Bilingual Literacy Edition',
    accentGradient: 'from-emerald-600 via-green-600 to-lime-500',
    badgeColor: 'bg-emerald-950/80 text-emerald-300 border-emerald-400/50',
    description:
      'Foundational Nursery Hausa reading and writing textbook introducing the five Hausa vowels (wasula), consonant-vowel syllables (ba, bi, bu), and hooked letters (ɓ, ɗ, ƙ).',
    createdAt: '2026-01-15T10:00:00Z',
    chapters: [
      {
        id: 'nur-005-ch1',
        chapterNumber: 1,
        title: 'Unit 1: Hausa Vowels (Wasula) & Syllable Tables',
        estimatedMinutes: 10,
        learningObjectives: [
          'Pronounce and write the five Hausa vowels: a, e, i, o, u.',
          'Read and copy two-letter Hausa syllables such as ba, be, bi, bo, bu.',
        ],
        content: [
          'In Hausa, vowels (Wasula) have clear steady sounds: A (/a/ as in father), E (/e/ as in egg), I (/i/ as in machine), O (/o/ as in open), U (/u/ as in rule).',
          'Join consonants (Baƙaƙe) with each vowel to read smoothly: ba, be, bi, bo, bu; da, de, di, do, du; ka, ke, ki, ko, ku; ma, me, mi, mo, mu; ta, te, ti, to, tu.',
          'Tracing & Writing Practice: Write "ba - ba" (baba = father), "ma - ma" (mama = mother), "gi - da" (gida = home), and "ru - wa" (ruwa = water).',
        ],
        keyTakeaway: 'Mastering two-letter Hausa consonant + vowel syllables makes reading whole words effortless.',
      },
      {
        id: 'nur-005-ch2',
        chapterNumber: 2,
        title: 'Unit 2: Special Hooked Hausa Letters (Ɓ, Ɗ, Ƙ) & Tracing',
        estimatedMinutes: 9,
        learningObjectives: [
          'Identify and trace the hooked Hausa letters Ɓ/ɓ, Ɗ/ɗ, and Ƙ/ƙ.',
          'Copy simple Hausa starter words: ɓera, ɗaki, ƙofa.',
        ],
        content: [
          'Standard Hausa Boko script includes special hooked letters with distinct sounds: Ɓ/ɓ (implosive b, as in ɓera = rat), Ɗ/ɗ (implosive d, as in ɗaki = room), and Ƙ/ƙ (ejective k, as in ƙofa = door).',
          'Writing Guide: Draw regular b, d, and k first, then add a crisp rounded hook at the top so ɓ never looks like plain b.',
          'Read Aloud & Copy: "ɓera" (rat), "ɗaki" (room), "ƙafa" (foot), "ƙwai" (egg), "ɗan makaranta" (school child).',
        ],
        keyTakeaway: 'Hooked letters (ɓ, ɗ, ƙ) change both the sound and meaning of written Hausa words.',
      },
    ],
  },

  // ================= PRIMARY SYLLABUS =================
  {
    id: 'LIB-PRI-001',
    title: 'Primary Mathematics: Fractions, Decimals & Geometry',
    subtitle: 'Core Primary Numeracy & Problem Solving',
    level: 'primary',
    classRange: 'Primary 4 - Primary 6',
    subject: 'Mathematics',
    syllabusCode: 'NERDC-PRI-MTH-401',
    author: 'Dr. A. Suleiman & M2 Numeracy Panel',
    edition: '2026 National Primary Edition',
    accentGradient: 'from-sky-500 via-blue-600 to-indigo-600',
    badgeColor: 'bg-sky-950/80 text-sky-300 border-sky-400/50',
    description:
      'Complete upper-primary mathematics textbook covering place value to millions, equivalent fractions, percentages, perimeter/area, and multi-step word problems.',
    createdAt: '2026-01-16T08:00:00Z',
    chapters: [
      {
        id: 'pri-001-ch1',
        chapterNumber: 1,
        title: 'Chapter 1: Understanding Equivalent Fractions',
        estimatedMinutes: 14,
        learningObjectives: [
          'Identify numerator and denominator in proper and improper fractions.',
          'Generate equivalent fractions by multiplying or dividing top and bottom by the same whole number.',
          'Add and subtract fractions with like and unlike denominators.',
        ],
        content: [
          'A fraction represents equal parts of a whole. The top number is the Numerator (parts shaded or taken) and the bottom number is the Denominator (total equal parts in the whole).',
          'Equivalent Fractions look different in numbers yet represent the exact same quantity. Multiplying both numerator and denominator by the same nonzero integer creates an equivalent fraction: 1/2 = 2/4 = 3/6 = 5/10.',
          'Worked Example: Add 1/3 + 1/6. Find the Lowest Common Denominator of 3 and 6, which is 6. Convert 1/3 to 2/6. Now add numerators: 2/6 + 1/6 = 3/6, which simplifies to 1/2.',
          'Practice Exercise: Simplify 12/16 to lowest terms (divide top and bottom by 4 to get 3/4). Compute 2/5 + 3/10 = 4/10 + 3/10 = 7/10.',
        ],
        keyTakeaway: 'Always convert unlike fractions to a common denominator before adding or subtracting.',
      },
      {
        id: 'pri-001-ch2',
        chapterNumber: 2,
        title: 'Chapter 2: Perimeter & Area of Rectangles and Squares',
        estimatedMinutes: 12,
        learningObjectives: [
          'Distinguish between perimeter (boundary distance) and area (surface covered).',
          'Apply Perimeter = 2 × (L + W) and Area = L × W accurately.',
        ],
        content: [
          'Perimeter measures the total distance around the outer edge of a flat shape, measured in cm or m. For a rectangle of length L and width W: Perimeter = 2 × (L + W).',
          'Area measures the space inside a shape, measured in square units (cm² or m²). For a rectangle: Area = Length × Width.',
          'Worked Example: A school garden is 12 m long and 8 m wide. Its Perimeter = 2 × (12 + 8) = 40 m of fencing. Its Area = 12 × 8 = 96 m².',
        ],
        keyTakeaway: 'Perimeter walks around the outside edge; Area tiles the inside surface.',
      },
    ],
  },
  {
    id: 'LIB-PRI-002',
    title: 'Primary English Comprehension & Grammar Mastery',
    subtitle: 'Parts of Speech, Sentence Structure & Composition',
    level: 'primary',
    classRange: 'Primary 3 - Primary 6',
    subject: 'English Language',
    syllabusCode: 'NERDC-PRI-ENG-302',
    author: 'Mrs. Grace Okafor',
    edition: '2026 National Primary Edition',
    accentGradient: 'from-violet-500 via-purple-600 to-fuchsia-600',
    badgeColor: 'bg-violet-950/80 text-violet-300 border-violet-400/50',
    description:
      'Structured primary English textbook strengthening reading comprehension, grammar accuracy (nouns, verbs, tenses, prepositions), and guided paragraph writing.',
    createdAt: '2026-01-18T08:00:00Z',
    chapters: [
      {
        id: 'pri-002-ch1',
        chapterNumber: 1,
        title: 'Chapter 1: Verbs & Subject-Verb Agreement',
        estimatedMinutes: 11,
        learningObjectives: [
          'Match singular subjects with singular verbs and plural subjects with plural verbs.',
          'Use present, past, and future verb tenses clearly in compositions.',
        ],
        content: [
          'Every complete English sentence needs a Subject (who or what performs the action) and a Verb (the action or state of being).',
          'Agreement Rule: A singular subject takes a verb ending in -s in the simple present tense ("The student reads daily"). A plural subject takes the base verb ("The students read daily").',
          'Irregular Verbs Reminder: go -> went -> gone; write -> wrote -> written; speak -> spoke -> spoken; teach -> taught -> taught.',
        ],
        keyTakeaway: 'Check whether your subject is singular or plural before choosing the present tense verb.',
      },
      {
        id: 'pri-002-ch2',
        chapterNumber: 2,
        title: 'Chapter 2: Reading for Main Idea & Supporting Details',
        estimatedMinutes: 13,
        learningObjectives: [
          'Identify the topic sentence of a passage.',
          'Answer inferential and vocabulary-in-context questions.',
        ],
        content: [
          'The main idea is the central point the author wants you to remember after reading a paragraph. It often appears in the first or last sentence.',
          'Supporting details give examples, facts, or reasons that explain why the main idea is true.',
          'Tip: When reading an unfamiliar word, read the whole sentence around it to find context clues.',
        ],
        keyTakeaway: 'Summarize each paragraph in one short sentence to capture its main idea quickly.',
      },
    ],
  },
  {
    id: 'LIB-PRI-003',
    title: 'Basic Science & Technology for Primary Schools',
    subtitle: 'Matter, Energy, Living Systems & Simple Machines',
    level: 'primary',
    classRange: 'Primary 4 - Primary 6',
    subject: 'Basic Science & Tech',
    syllabusCode: 'NERDC-PRI-SCI-405',
    author: 'M2 STEM Curriculum Collective',
    edition: '2026 Revised Syllabus',
    accentGradient: 'from-cyan-500 via-sky-500 to-teal-500',
    badgeColor: 'bg-cyan-950/80 text-cyan-300 border-cyan-400/50',
    description:
      'Hands-on primary science guide exploring states of matter, solar energy, human digestive and respiratory systems, weather instruments, and simple machines.',
    createdAt: '2026-01-20T08:00:00Z',
    chapters: [
      {
        id: 'pri-003-ch1',
        chapterNumber: 1,
        title: 'Chapter 1: States of Matter & Changes of State',
        estimatedMinutes: 12,
        learningObjectives: [
          'Compare solids, liquids, and gases by shape and volume.',
          'Explain melting, freezing, evaporation, and condensation.',
        ],
        content: [
          'Matter is anything that has mass and occupies space. On Earth, matter appears commonly in three states: Solid, Liquid, and Gas.',
          'Solids have a fixed shape and fixed volume (like a wooden desk or ice cube). Liquids have a fixed volume but take the shape of their container (like water or milk). Gases expand to fill any container and have no fixed shape or volume (like air or steam).',
          'Heating adds energy: Ice melts into liquid water (melting), and liquid water turns into vapor (evaporation). Cooling removes heat: vapor turns back into liquid droplets (condensation), and liquid freezes into ice.',
        ],
        keyTakeaway: 'Adding or removing heat changes matter between solid, liquid, and gas without creating new substances.',
      },
      {
        id: 'pri-003-ch2',
        chapterNumber: 2,
        title: 'Chapter 2: Six Simple Machines in Daily Life',
        estimatedMinutes: 10,
        learningObjectives: [
          'Name the lever, pulley, inclined plane, wheel and axle, wedge, and screw.',
          'Explain how machines make heavy work easier.',
        ],
        content: [
          'Simple machines change the size or direction of a force so humans can lift or move loads with less effort.',
          'Examples at school: a flagpole rope uses a Pulley; a wheelbarrow uses a Lever plus Wheel and Axle; a wheelchair ramp is an Inclined Plane; a pair of scissors uses twin Levers and Wedges.',
        ],
        keyTakeaway: 'Simple machines multiply force or redirect effort to accomplish physical work safely.',
      },
    ],
  },
  {
    id: 'LIB-PRI-004',
    title: 'Primary English Handwriting, Spelling & Composition',
    subtitle: 'Structured Reading Fluency, Dictation & Paragraph Writing',
    level: 'primary',
    classRange: 'Primary 1 - Primary 5',
    subject: 'English Reading & Writing',
    syllabusCode: 'NERDC-PRI-ERW-406',
    author: 'Mrs. Grace Okafor & M2 Literacy Panel',
    edition: '2026 National Primary Edition',
    accentGradient: 'from-blue-600 via-indigo-500 to-sky-500',
    badgeColor: 'bg-sky-950/80 text-sky-300 border-sky-400/50',
    description:
      'Complete Primary English reading and writing manual developing cursive/print penmanship, phonics spelling patterns, punctuation rules, and guided story composition.',
    createdAt: '2026-01-21T08:00:00Z',
    chapters: [
      {
        id: 'pri-004-ch1',
        chapterNumber: 1,
        title: 'Chapter 1: Penmanship, Capitalization & Punctuation',
        estimatedMinutes: 12,
        learningObjectives: [
          'Keep tall letters (b, d, h, k, l, t) and descenders (g, j, p, q, y) proportional.',
          'Apply capital letters, periods, commas, and question marks accurately.',
        ],
        content: [
          'Legible writing respects three ruler zones: the sky line for tall stems, the middle waist line for body letters (a, c, e, m, n), and the ground drop for tails (g, p, y).',
          'Punctuation Rules: Every English sentence starts with a Capital Letter and ends with a Full Stop (.), Question Mark (?), or Exclamation Mark (!). Proper names of people, schools, and days of the week always start with capitals.',
          'Dictation Exercise: Rewrite cleanly — "On Monday morning, Amina and Bello walked to M2 Primary School with their clean notebooks."',
        ],
        keyTakeaway: 'Uniform letter height and clear punctuation make written English easy to read and grade.',
      },
      {
        id: 'pri-004-ch2',
        chapterNumber: 2,
        title: 'Chapter 2: Phonics Spelling Patterns & Short Stories',
        estimatedMinutes: 14,
        learningObjectives: [
          'Spell silent-e words, consonant blends (br, cl, st), and vowel teams (ea, oa, ai).',
          'Write a coherent 5-sentence narrative paragraph with beginning, middle, and ending.',
        ],
        content: [
          'Magic Silent-E Rule: Adding silent e at the end changes a short vowel to a long vowel sound — cap -> cape, kit -> kite, hop -> hope, tub -> tube.',
          'Paragraph Writing Frame: Sentence 1 introduces the setting and character. Sentences 2–3 describe what happened first and next. Sentence 4 explains the result. Sentence 5 closes the idea.',
        ],
        keyTakeaway: 'Plan a beginning, middle, and ending before writing any English story or composition.',
      },
    ],
  },
  {
    id: 'LIB-PRI-005',
    title: 'Primary Hausa Reading & Writing (Karatu da Rubutu)',
    subtitle: 'Boko Orthography, Digraphs, Dictation & Short Passages',
    level: 'primary',
    classRange: 'Primary 2 - Primary 6',
    subject: 'Hausa Reading & Writing',
    syllabusCode: 'NERDC-PRI-HAU-407',
    author: 'Mallam Yakubu Danladi',
    edition: '2026 National Primary Edition',
    accentGradient: 'from-teal-600 via-emerald-600 to-green-500',
    badgeColor: 'bg-emerald-950/80 text-emerald-300 border-emerald-400/50',
    description:
      'Primary-level Hausa literacy textbook covering full Hausa alphabet mastery, double consonants (sh, ts, kw, gw, ky), word division rules, reading passages, and sentence writing.',
    createdAt: '2026-01-21T10:00:00Z',
    chapters: [
      {
        id: 'pri-005-ch1',
        chapterNumber: 1,
        title: 'Chapter 1: Hausa Consonants, Digraphs (sh, ts) & Spelling',
        estimatedMinutes: 13,
        learningObjectives: [
          'Read and write standard Hausa digraphs: sh, ts, gw, kw, ƙw, ky, gy, fy.',
          'Distinguish plain k/b/d from hooked ƙ/ɓ/ɗ in written dictation.',
        ],
        content: [
          'Beyond single consonants, Hausa writing uses joined consonant pairs (digraphs) for single spoken sounds: sh (shinkafa = rice), ts (tsuntsu = bird), kw (kwando = basket), gw (gwamnati = government), ky (kyauta = gift).',
          'Minimal Pair Spelling Contrast: Notice how hooked letters change word meaning — "kasa" (earth/country) vs "ƙasa" (down/ground), "daka" (pounding) vs "ɗaka" (rooms), "bata" (spoil) vs "ɓata" (lose/get lost).',
          'Writing Practice: Copy these words carefully five times each — makaranta (school), littafi (book), allo (chalkboard), alƙalami (pen), tebur (desk).',
        ],
        keyTakeaway: 'Paying attention to digraphs (sh, ts, kw) and hooked letters ensures accurate Hausa spelling.',
      },
      {
        id: 'pri-005-ch2',
        chapterNumber: 2,
        title: 'Chapter 2: Reading Hausa Passages & Copying Sentences',
        estimatedMinutes: 14,
        learningObjectives: [
          'Read short Hausa stories aloud with correct rhythm and pause marks.',
          'Answer comprehension questions and compose 5 original Hausa sentences.',
        ],
        content: [
          'Reading Passage: "Sani ɗalibi ne mai himma. Yana tashi da safe, ya wanke fuska, sannan ya tafi makaranta tare da ƙanwarsa Halima. A aji, suna koyon karatu da rubutu na Turanci da Hausa."',
          'English Meaning Guide: "Sani is a diligent student. He wakes up in the morning, washes his face, and goes to school with his younger sister Halima. In class, they learn reading and writing in English and Hausa."',
          'Guided Writing Prompt: Write four complete Hausa sentences describing your school morning, using "Ina" (I am), "Makaranta" (School), "Malami" (Teacher), and "Littafi" (Book).',
        ],
        keyTakeaway: 'Daily reading aloud paired with copying model passages rapidly builds Hausa literacy.',
      },
    ],
  },
  {
    id: 'LIB-PRI-006',
    title: 'Bilingual English–Hausa Reading Fluency & Vocabulary',
    subtitle: 'Parallel Texts, Classroom Phrases & Writing Exercises',
    level: 'primary',
    classRange: 'Primary 3 - Primary 6',
    subject: 'English & Hausa Literacy',
    syllabusCode: 'NERDC-PRI-BIL-408',
    author: 'M2 Bilingual Curriculum Team',
    edition: '2026 Integrated Edition',
    accentGradient: 'from-cyan-600 via-sky-600 to-emerald-600',
    badgeColor: 'bg-cyan-950/80 text-cyan-300 border-cyan-400/50',
    description:
      'Dual-language reading and writing workbook placing English and Hausa sentences side by side so primary pupils strengthen vocabulary, grammar awareness, and fluent reading in both languages.',
    createdAt: '2026-01-21T12:00:00Z',
    chapters: [
      {
        id: 'pri-006-ch1',
        chapterNumber: 1,
        title: 'Chapter 1: Parallel School & Family Vocabulary',
        estimatedMinutes: 12,
        learningObjectives: [
          'Read and write 15 core nouns and action verbs in both English and Hausa.',
          'Match everyday classroom instructions across both languages.',
        ],
        content: [
          'Learning words in pairs strengthens memory in both English and Hausa: Book = Littafi | Pen = Alƙalami | Teacher = Malami / Malama | Student = Ɗalibi / Ɗaliba | Classroom = Aji | Reading = Karatu | Writing = Rubutu.',
          'Parallel Classroom Phrases: "Open your book" = "Buɗe littafinka". "Write your name neatly" = "Rubuta sunanka da kyau". "Read page four aloud" = "Karanta shafi na huɗu da ƙarfi".',
          'Writing Drill: Write five bilingual flash sentences pairing the English sentence on line 1 and its Hausa equivalent on line 2.',
        ],
        keyTakeaway: 'Comparing sentence patterns side by side improves reading speed in both English and Hausa.',
      },
    ],
  },

  // ================= SECONDARY SYLLABUS =================
  {
    id: 'LIB-SEC-001',
    title: 'Senior Secondary Physics: Mechanics, Waves & Electricity',
    subtitle: 'WAEC / IGCSE Core Secondary Syllabus',
    level: 'secondary',
    classRange: 'JSS 3 - SSS 3',
    subject: 'Physics',
    syllabusCode: 'WAEC-SEC-PHY-501',
    author: 'Prof. I. Danjuma',
    edition: '2026 Exam Mastery Edition',
    accentGradient: 'from-blue-600 via-indigo-600 to-violet-600',
    badgeColor: 'bg-indigo-950/80 text-indigo-300 border-indigo-400/50',
    description:
      'Rigorous secondary physics textbook featuring derivations, worked numerical problems, SI units, Newton’s laws of motion, wave optics, and Ohm’s law circuits.',
    createdAt: '2026-01-22T08:00:00Z',
    chapters: [
      {
        id: 'sec-001-ch1',
        chapterNumber: 1,
        title: 'Chapter 1: Equations of Uniformly Accelerated Motion',
        estimatedMinutes: 18,
        learningObjectives: [
          'Differentiate scalar and vector quantities (speed vs velocity, distance vs displacement).',
          'Derive and apply v = u + at, s = ut + 1/2 at², and v² = u² + 2as.',
        ],
        content: [
          'Kinematics describes motion without reference to the forces causing it. Velocity (m/s) is displacement per unit time and carries direction, whereas acceleration (m/s²) is the rate of change of velocity.',
          'First Equation: Since a = (v - u) / t, rearranging gives v = u + at. Second Equation: Average velocity is (u + v)/2, so displacement s = ((u + u + at)/2)t = ut + 0.5at². Third Equation: Eliminating t yields v² = u² + 2as.',
          'Worked Problem: A bus starts from rest (u = 0) and accelerates uniformly at 2.5 m/s² for 8 seconds. Final velocity v = 0 + (2.5 × 8) = 20 m/s. Distance covered s = 0.5 × 2.5 × 64 = 80 m.',
        ],
        keyTakeaway: 'List known variables (u, v, a, s, t) before selecting the kinematic equation with one unknown.',
      },
      {
        id: 'sec-001-ch2',
        chapterNumber: 2,
        title: 'Chapter 2: Electric Circuits & Ohm’s Law',
        estimatedMinutes: 16,
        learningObjectives: [
          'State Ohm’s Law and define potential difference, current, and resistance.',
          'Compute equivalent resistance for series and parallel resistor networks.',
        ],
        content: [
          'Ohm’s Law states that the current I through a metallic conductor is directly proportional to the potential difference V across its ends, provided temperature and physical conditions remain constant: V = I × R.',
          'Series Resistors: Total resistance R_total = R1 + R2 + R3. The same current flows through each resistor.',
          'Parallel Resistors: 1 / R_total = 1/R1 + 1/R2. The voltage across each branch is identical.',
        ],
        keyTakeaway: 'Series splits voltage across components; parallel splits current across branches.',
      },
    ],
  },
  {
    id: 'LIB-SEC-002',
    title: 'Secondary Chemistry: Atomic Structure, Mole Concept & Acids',
    subtitle: 'Foundational & Senior Secondary Chemical Principles',
    level: 'secondary',
    classRange: 'SSS 1 - SSS 3',
    subject: 'Chemistry',
    syllabusCode: 'WAEC-SEC-CHM-502',
    author: 'Dr. Fatima Bello',
    edition: '2026 Exam Mastery Edition',
    accentGradient: 'from-teal-500 via-emerald-600 to-green-600',
    badgeColor: 'bg-teal-950/80 text-teal-300 border-teal-400/50',
    description:
      'Complete secondary chemistry companion covering electronic configuration, periodic trends, stoichiometry, volumetric titration calculations, and pH equilibria.',
    createdAt: '2026-01-24T08:00:00Z',
    chapters: [
      {
        id: 'sec-002-ch1',
        chapterNumber: 1,
        title: 'Chapter 1: Stoichiometry & The Mole Concept',
        estimatedMinutes: 15,
        learningObjectives: [
          'Calculate molar mass from relative atomic masses.',
          'Convert between mass (g), moles (mol), and concentration (mol/dm³).',
        ],
        content: [
          'One mole of any substance contains Avogadro’s number (6.02 × 10²³) of elementary particles. The fundamental bridge formula is: n = mass (g) / Molar Mass (g/mol).',
          'For solutions, concentration C (mol/dm³) = moles (n) / Volume (dm³), where 1000 cm³ = 1 dm³.',
          'Worked Titration Check: 25.0 cm³ of 0.10 mol/dm³ NaOH neutralizes 20.0 cm³ of HCl. Using C_a V_a / C_b V_b = 1/1, acid concentration C_a = (0.10 × 25.0) / 20.0 = 0.125 mol/dm³.',
        ],
        keyTakeaway: 'Always balance the chemical equation first to obtain the exact mole ratio.',
      },
    ],
  },
  {
    id: 'LIB-SEC-003',
    title: 'Secondary Mathematics: Algebra, Quadratics & Trigonometry',
    subtitle: 'Junior to Senior Secondary Examination Syllabus',
    level: 'secondary',
    classRange: 'JSS 1 - SSS 3',
    subject: 'Mathematics',
    syllabusCode: 'WAEC-SEC-MTH-503',
    author: 'M2 Mathematics Directorate',
    edition: '2026 Revised Syllabus',
    accentGradient: 'from-amber-600 via-orange-600 to-rose-600',
    badgeColor: 'bg-orange-950/80 text-orange-300 border-orange-400/50',
    description:
      'Comprehensive secondary algebra and geometry text covering linear systems, quadratic factorization & formula, circle theorems, and SOH-CAH-TOA trigonometry.',
    createdAt: '2026-01-25T08:00:00Z',
    chapters: [
      {
        id: 'sec-003-ch1',
        chapterNumber: 1,
        title: 'Chapter 1: Solving Quadratic Equations',
        estimatedMinutes: 16,
        learningObjectives: [
          'Solve ax² + bx + c = 0 by factorization and completing the square.',
          'Evaluate the discriminant b² - 4ac to determine root nature.',
        ],
        content: [
          'A quadratic equation has standard form ax² + bx + c = 0 where a ≠ 0. Always bring all terms to one side before factorizing.',
          'Quadratic Formula: x = (-b ± √(b² - 4ac)) / (2a). When discriminant Δ = b² - 4ac > 0, there are two distinct real roots; when Δ = 0, one repeated root; when Δ < 0, complex roots.',
          'Worked Example: Solve x² - 5x + 6 = 0. Find two numbers multiplying to +6 and adding to -5: (-2) and (-3). Thus (x - 2)(x - 3) = 0, giving x = 2 or x = 3.',
        ],
        keyTakeaway: 'Verify both roots by substituting each value back into the original quadratic equation.',
      },
      {
        id: 'sec-003-ch2',
        chapterNumber: 2,
        title: 'Chapter 2: Right-Angled Trigonometry (SOH-CAH-TOA)',
        estimatedMinutes: 14,
        learningObjectives: [
          'Label Hypotenuse, Opposite, and Adjacent sides relative to angle θ.',
          'Solve heights, angles of elevation, and distances using sin, cos, and tan.',
        ],
        content: [
          'In any right-angled triangle relative to acute angle θ: sin θ = Opposite / Hypotenuse (SOH), cos θ = Adjacent / Hypotenuse (CAH), and tan θ = Opposite / Adjacent (TOA).',
          'Angle of Elevation is measured upward from the horizontal eye line; Angle of Depression is measured downward from the horizontal.',
        ],
        keyTakeaway: 'Draw and label the right-angled triangle clearly before picking sin, cos, or tan.',
      },
    ],
  },
  {
    id: 'LIB-SEC-004',
    title: 'Secondary Biology & Civic Digital Literacy',
    subtitle: 'Cell Biology, Ecology, Genetics & Ethical Computing',
    level: 'secondary',
    classRange: 'JSS 2 - SSS 3',
    subject: 'Biology & ICT',
    syllabusCode: 'WAEC-SEC-BIO-504',
    author: 'Dr. C. Nwosu & M2 Digital Studies',
    edition: '2026 Revised Syllabus',
    accentGradient: 'from-fuchsia-600 via-purple-600 to-indigo-600',
    badgeColor: 'bg-purple-950/80 text-purple-300 border-purple-400/50',
    description:
      'Dual-discipline secondary syllabus volume pairing cell biology, photosynthesis, and Mendelian genetics with modern cybersecurity and digital citizenship.',
    createdAt: '2026-01-28T08:00:00Z',
    chapters: [
      {
        id: 'sec-004-ch1',
        chapterNumber: 1,
        title: 'Chapter 1: Cell Structure & Photosynthesis',
        estimatedMinutes: 15,
        learningObjectives: [
          'Contrast plant and animal cell organelles (cell wall, chloroplast, mitochondria, nucleus).',
          'Write the balanced equation for photosynthesis.',
        ],
        content: [
          'All living organisms are composed of cells. The Nucleus controls genetic instructions (DNA), Mitochondria generate cellular energy (ATP) via respiration, and Ribosomes synthesize proteins.',
          'Plant cells additionally contain a rigid Cellulose Cell Wall, large central vacuole, and Chloroplasts packed with chlorophyll.',
          'Photosynthesis converts carbon dioxide and water into glucose and oxygen using sunlight: 6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂.',
        ],
        keyTakeaway: 'Respiration releases chemical energy in all cells; photosynthesis captures solar energy in green plants.',
      },
    ],
  },
  {
    id: 'LIB-SEC-005',
    title: 'Secondary English Essay Writing, Summary & Rhetoric',
    subtitle: 'Academic Reading Comprehension, Formal Letters & Composition',
    level: 'secondary',
    classRange: 'JSS 1 - SSS 3',
    subject: 'English Reading & Writing',
    syllabusCode: 'WAEC-SEC-ERW-505',
    author: 'Prof. E. Chukwuma & M2 English Panel',
    edition: '2026 Exam Mastery Edition',
    accentGradient: 'from-sky-600 via-blue-700 to-indigo-700',
    badgeColor: 'bg-sky-950/80 text-sky-300 border-sky-400/50',
    description:
      'Upper-school English literacy guide mastering formal letters, argumentative/expository essays, WAEC-style precision summary writing, and critical reading inference.',
    createdAt: '2026-01-29T08:00:00Z',
    chapters: [
      {
        id: 'sec-005-ch1',
        chapterNumber: 1,
        title: 'Chapter 1: Formal Letters & Structured Essay Writing',
        estimatedMinutes: 17,
        learningObjectives: [
          'Format formal letters with two addresses, salutation, underlined heading, body, and subscript.',
          'Construct thesis-driven expository and argumentative paragraphs using cohesive markers.',
        ],
        content: [
          'Every high-scoring secondary essay combines clarity of thought with disciplined structure: an engaging Hook + Thesis Statement in Paragraph 1, unified Topic Sentences + Evidence in Body Paragraphs 2–4, and a decisive Concluding Synthesis.',
          'Formal Letter Standard: Sender’s address (top right), Date, Recipient’s official title and address (left), Salutation ("Dear Sir/Madam,"), Centered/Underlined Heading, formal objective tone with zero slang or contractions, and "Yours faithfully," followed by signature and full name.',
          'Cohesive Transitions: Use "Furthermore," "Consequently," "In contrast," and "Nevertheless" to guide readers cleanly across arguments.',
        ],
        keyTakeaway: 'Strong essays pair one clear main idea per paragraph with formal register and smooth transitions.',
      },
      {
        id: 'sec-005-ch2',
        chapterNumber: 2,
        title: 'Chapter 2: Critical Reading & Precision Summary Skills',
        estimatedMinutes: 15,
        learningObjectives: [
          'Extract core points from dense prose while stripping examples and repetition.',
          'Write concise one-sentence answers using your own words.',
        ],
        content: [
          'Summary writing tests comprehension and economy of language. Read the full passage twice: first for overall theme, second to underline central claims.',
          'Golden Rules of Summary: Never lift whole sentences verbatim when asked to paraphrase; avoid unnecessary adjectives or anecdotes; answer using complete grammatical sentences aligned directly to the prompt.',
        ],
        keyTakeaway: 'Separate core claims from illustrative examples before drafting concise summary sentences.',
      },
    ],
  },
  {
    id: 'LIB-SEC-006',
    title: 'Secondary Hausa Composition, Grammar & Literature',
    subtitle: 'Standard Boko Orthography, Formal Insha’i, Letters & Proverbs',
    level: 'secondary',
    classRange: 'JSS 1 - SSS 3',
    subject: 'Hausa Reading & Writing',
    syllabusCode: 'WAEC-SEC-HAU-506',
    author: 'Dr. Ibrahim K. Zaria',
    edition: '2026 Exam Mastery Edition',
    accentGradient: 'from-emerald-600 via-teal-600 to-cyan-600',
    badgeColor: 'bg-emerald-950/80 text-emerald-300 border-emerald-400/50',
    description:
      'Comprehensive secondary Hausa reading and writing syllabus text covering standard orthography rules (Rubutun Boko), noun gender & tense morphology, essay composition (Insha’i), formal letters (Wasiƙa), and classical proverbs (Karin Magana).',
    createdAt: '2026-01-30T08:00:00Z',
    chapters: [
      {
        id: 'sec-006-ch1',
        chapterNumber: 1,
        title: 'Chapter 1: Standard Hausa Orthography & Grammar (Nahawu)',
        estimatedMinutes: 16,
        learningObjectives: [
          'Apply official word-boundary and consonant-doubling rules in Hausa writing.',
          'Distinguish masculine and feminine noun agreement and pronoun aspect markers.',
        ],
        content: [
          'Standard Hausa orthography separates pre-verbal person/aspect pronouns from verbs in affirmative sentences ("Ya rubuta wasiƙa", "Sun karanta littafi") while keeping stabilized linkers consistent.',
          'Grammatical Gender (Namiji da Mace): Hausa nouns are either masculine (ending often in consonants or vowels like -i, -u, -e: gida, tebur, malami) or feminine (commonly ending in -a: makaranta, ƙofa, riga, malama), governing the linker "-n" (gidan Sani) vs "-r/-ta" (makarantar yara).',
          'Hooked Letters Precision: Always write ɓ, ɗ, ƙ, and glottalized ’y accurately — for example, ’ya’ya (children), ɗalibi (student), ƙwarewa (proficiency), ɓangare (section).',
        ],
        keyTakeaway: 'Correct word spacing, gender linkers (-n / -r), and hooked letters define polished secondary Hausa writing.',
      },
      {
        id: 'sec-006-ch2',
        chapterNumber: 2,
        title: 'Chapter 2: Hausa Essay (Insha’i), Letters & Literary Reading',
        estimatedMinutes: 18,
        learningObjectives: [
          'Compose well-structured Hausa argumentative and descriptive essays (Insha’i).',
          'Interpret common Hausa proverbs (Karin Magana) and formal letter conventions.',
        ],
        content: [
          'Writing Formal Hausa Letters (Wasiƙar Hukuma): Include writer’s address ("Adireshin Marubuci"), date ("Kwanan Wata"), recipient address ("Adireshin Wanda Ake Rubutawa"), formal salutation ("Ya Mai Girma..."), underlined subject title ("Taken Wasiƙa"), respectful body paragraphs, and formal closing ("Naku mai biyayya").',
          'Selected Proverbs (Karin Magana) for Reading & Essay Style: "Ilimi gishirin zaman duniya" (Knowledge is the salt of living in the world); "Hakuri maganin duniya" (Patience is the remedy for life’s trials); "Ruwa ba ya tsami banza" (Every effect has an underlying cause).',
          'Composition Exercise: Draft a 200-word Hausa essay titled "Muhimmancin Karatu da Rubutu a Rayuwar Ɗalibi" (The Importance of Reading and Writing in a Student’s Life).',
        ],
        keyTakeaway: 'Effective Hausa essays blend clear organization, formal vocabulary, and well-placed proverbs.',
      },
    ],
  },
  {
    id: 'LIB-SEC-007',
    title: 'Bilingual English & Hausa Comprehension & Creative Writing',
    subtitle: 'Comparative Stylistics, Translation & Proofreading Workshop',
    level: 'secondary',
    classRange: 'JSS 2 - SSS 3',
    subject: 'English & Hausa Literacy',
    syllabusCode: 'WAEC-SEC-BIL-507',
    author: 'M2 Language & Literature Fellows',
    edition: '2026 Bilingual Mastery Edition',
    accentGradient: 'from-violet-600 via-purple-600 to-sky-600',
    badgeColor: 'bg-purple-950/80 text-purple-300 border-purple-400/50',
    description:
      'Advanced secondary workshop strengthening bilingual comprehension, literary appreciation, accurate English-to-Hausa and Hausa-to-English translation, and editorial proofreading.',
    createdAt: '2026-01-31T08:00:00Z',
    chapters: [
      {
        id: 'sec-007-ch1',
        chapterNumber: 1,
        title: 'Chapter 1: Parallel Comprehension & Faithfulness in Translation',
        estimatedMinutes: 16,
        learningObjectives: [
          'Identify metaphor, simile, and personification in English and Hausa passages.',
          'Translate idiomatic meaning accurately without literal word-for-word distortion.',
        ],
        content: [
          'Strong bilingual writers translate meaning and tone, not merely isolated dictionary words. Consider idiom adaptation: "Diligence opens every closed door" translates naturally into Hausa as "Naci da ƙoƙari suna buɗe kowace ƙofa ta nasara."',
          'Proofreading Checklist: Verify subject-verb agreement in English, pronoun aspect markers and hooked consonants (ɓ, ɗ, ƙ, ’y) in Hausa, paragraph transitions, and consistent punctuation across both drafts.',
        ],
        keyTakeaway: 'Careful proofreading and idiomatic accuracy elevate both English and Hausa written work.',
      },
    ],
  },
];

export class M2AlphaLibraryEngine {
  private static instance: M2AlphaLibraryEngine | null = null;
  private books: Map<string, LibraryBookRecord> = new Map();
  private progressMap: Map<string, LibraryReadingProgress> = new Map();
  private missingRequests: Map<string, LibraryMissingBookRequest> = new Map();
  private reportedSearchKeys: Set<string> = new Set();
  private listeners: Set<() => void> = new Set();
  private auditEngine: SecurityAuditEngine;
  private visibilityEngine: VisibilityEngine;
  private connectivityDriver: UniversalConnectivityDriverEngine;

  private constructor() {
    this.auditEngine = SecurityAuditEngine.getInstance();
    this.visibilityEngine = VisibilityEngine.getInstance();
    this.connectivityDriver = UniversalConnectivityDriverEngine.getInstance();
    this.loadBooks();
    this.loadProgress();
    this.loadMissingRequests();
  }

  public static getInstance(): M2AlphaLibraryEngine {
    if (!M2AlphaLibraryEngine.instance) {
      M2AlphaLibraryEngine.instance = new M2AlphaLibraryEngine();
    }
    return M2AlphaLibraryEngine.instance;
  }

  private getStorage(): Storage | null {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage;
      }
    } catch {
      // Ignore storage unavailability
    }
    return null;
  }

  private loadBooks(): void {
    for (const book of BUILTIN_SYLLABUS_BOOKS) {
      this.books.set(book.id, {
        ...book,
        chapters: book.chapters.map((ch) => ({ ...ch, learningObjectives: [...ch.learningObjectives], content: [...ch.content] })),
      });
    }

    const storage = this.getStorage();
    if (!storage) return;
    try {
      const raw = storage.getItem(BOOKS_STORAGE_KEY);
      if (raw) {
        const customBooks = JSON.parse(raw) as LibraryBookRecord[];
        if (Array.isArray(customBooks)) {
          for (const b of customBooks) {
            if (b && b.id && Array.isArray(b.chapters) && b.chapters.length > 0) {
              this.books.set(b.id, b);
            }
          }
        }
      }
    } catch {
      // Preserve built-in catalog on parse error
    }
  }

  private persistCustomBooks(): void {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      const builtinIds = new Set(BUILTIN_SYLLABUS_BOOKS.map((b) => b.id));
      const custom = Array.from(this.books.values()).filter((b) => !builtinIds.has(b.id));
      storage.setItem(BOOKS_STORAGE_KEY, JSON.stringify(custom));
    } catch {
      // Ignore quota errors
    }
  }

  private loadProgress(): void {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      const raw = storage.getItem(PROGRESS_STORAGE_KEY);
      if (raw) {
        const list = JSON.parse(raw) as LibraryReadingProgress[];
        if (Array.isArray(list)) {
          for (const item of list) {
            if (item && item.userId && item.bookId) {
              this.progressMap.set(`${item.userId}:${item.bookId}`, item);
            }
          }
        }
      }
    } catch {
      // Ignore corrupted local progress
    }
  }

  private persistProgress(): void {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(Array.from(this.progressMap.values())));
    } catch {
      // Ignore quota errors
    }
  }

  public getAllBooks(): LibraryBookRecord[] {
    return Array.from(this.books.values()).sort((a, b) => a.title.localeCompare(b.title));
  }

  public getBooksByLevel(level?: LibraryLevel | 'all'): LibraryBookRecord[] {
    const all = this.getAllBooks();
    if (!level || level === 'all') return all;
    return all.filter((b) => b.level === level);
  }

  public getSubjects(level?: LibraryLevel | 'all'): string[] {
    const set = new Set<string>();
    for (const book of this.getBooksByLevel(level)) {
      set.add(book.subject);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  public searchBooks(query: string, level: LibraryLevel | 'all' = 'all', subject = 'All'): LibraryBookRecord[] {
    const q = query.trim().toLowerCase();
    return this.getBooksByLevel(level).filter((book) => {
      const matchesSubject = subject === 'All' || book.subject === subject;
      if (!matchesSubject) return false;
      if (!q) return true;
      return (
        book.title.toLowerCase().includes(q) ||
        book.subtitle.toLowerCase().includes(q) ||
        book.subject.toLowerCase().includes(q) ||
        book.classRange.toLowerCase().includes(q) ||
        book.syllabusCode.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q)
      );
    });
  }

  public getBookById(bookId: string): LibraryBookRecord | undefined {
    return this.books.get(bookId);
  }

  public getReadingProgress(userId: string, bookId: string): LibraryReadingProgress {
    const key = `${userId}:${bookId}`;
    return (
      this.progressMap.get(key) || {
        userId,
        bookId,
        lastChapterIndex: 0,
        completedChapterIds: [],
        isBookmarked: false,
        updatedAt: new Date().toISOString(),
      }
    );
  }

  public getUserProgressMap(userId: string): Record<string, LibraryReadingProgress> {
    const out: Record<string, LibraryReadingProgress> = {};
    for (const prog of this.progressMap.values()) {
      if (prog.userId === userId) {
        out[prog.bookId] = prog;
      }
    }
    return out;
  }

  public toggleBookmark(userId: string, bookId: string): LibraryReadingProgress {
    const key = `${userId}:${bookId}`;
    const existing = this.getReadingProgress(userId, bookId);
    const updated: LibraryReadingProgress = {
      ...existing,
      isBookmarked: !existing.isBookmarked,
      updatedAt: new Date().toISOString(),
    };
    this.progressMap.set(key, updated);
    this.persistProgress();
    this.notify();
    return updated;
  }

  public markChapterRead(
    userId: string,
    bookId: string,
    chapterIndex: number,
    chapterId: string,
    markCompleted = true
  ): LibraryReadingProgress {
    const key = `${userId}:${bookId}`;
    const existing = this.getReadingProgress(userId, bookId);
    const completed = new Set(existing.completedChapterIds);
    if (markCompleted && chapterId) {
      completed.add(chapterId);
    }
    const updated: LibraryReadingProgress = {
      ...existing,
      lastChapterIndex: Math.max(0, chapterIndex),
      completedChapterIds: Array.from(completed),
      updatedAt: new Date().toISOString(),
    };
    this.progressMap.set(key, updated);
    this.persistProgress();
    this.notify();
    return updated;
  }

  private loadMissingRequests(): void {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      const raw = storage.getItem(REQUESTS_STORAGE_KEY);
      if (raw) {
        const list = JSON.parse(raw) as LibraryMissingBookRequest[];
        if (Array.isArray(list)) {
          for (const item of list) {
            if (item && item.id && item.query) {
              this.missingRequests.set(item.id, item);
            }
          }
        }
      }
    } catch {
      // Ignore corrupted local requests
    }
  }

  private persistMissingRequests(): void {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.setItem(
        REQUESTS_STORAGE_KEY,
        JSON.stringify(Array.from(this.missingRequests.values()).slice(0, 100))
      );
    } catch {
      // Ignore quota errors
    }
  }

  private async getCsrfTokenForFetch(): Promise<string> {
    if (typeof document === 'undefined') return '';
    const match = document.cookie.match(/(?:^|;\s*)m2_csrf=([^;]+)/);
    if (match?.[1]) return decodeURIComponent(match[1]);
    try {
      const res = await fetch('/api/auth/csrf', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        return data.csrfToken || '';
      }
    } catch {
      // Ignore
    }
    return '';
  }

  /**
   * STRICT POLICY:
   * Only School Admin and Super Admin can upload new books into M2 Alpha Library.
   */
  public canPublishBooks(session: UserSession | null): boolean {
    if (!session) return false;
    return session.role === 'super_admin' || session.role === 'school_admin';
  }

  /**
   * STRICT POLICY:
   * M2 Alpha AI book search & recommendation curation works ONLY in School Admin and Super Admin.
   */
  public canUseAlphaAi(session: UserSession | null): boolean {
    if (!session) return false;
    return session.role === 'super_admin' || session.role === 'school_admin';
  }

  public publishSyllabusBook(
    input: {
      title: string;
      subtitle?: string;
      level: LibraryLevel;
      classRange: string;
      subject: string;
      syllabusCode?: string;
      description: string;
      chapterTitle: string;
      chapterBody: string;
      learningObjective?: string;
      aiCurated?: boolean;
      aiRecommendationSummary?: string;
      targetTenantId?: TenantId | 'global';
    },
    actor: UserSession,
    linkedRequestId?: string
  ): LibraryBookRecord {
    if (!this.canPublishBooks(actor)) {
      throw new Error('Unauthorized: Only School Admin and Super Admin can upload new books to M2 Alpha Library.');
    }

    const title = input.title.trim();
    const subject = input.subject.trim();
    const classRange = input.classRange.trim();
    const chapterTitle = input.chapterTitle.trim();
    const chapterBody = input.chapterBody.trim();

    if (!title || !subject || !classRange || !chapterTitle || !chapterBody) {
      throw new Error('Title, subject, class range, chapter title, and reading content are required.');
    }

    const levelStyles: Record<LibraryLevel, { gradient: string; badge: string; prefix: string }> = {
      nursery: {
        gradient: 'from-rose-600 via-pink-600 to-amber-500',
        badge: 'bg-rose-950/80 text-rose-300 border-rose-400/50',
        prefix: 'LIB-NUR',
      },
      primary: {
        gradient: 'from-sky-500 via-blue-600 to-cyan-500',
        badge: 'bg-sky-950/80 text-sky-300 border-sky-400/50',
        prefix: 'LIB-PRI',
      },
      secondary: {
        gradient: 'from-indigo-600 via-violet-600 to-emerald-600',
        badge: 'bg-indigo-950/80 text-indigo-300 border-indigo-400/50',
        prefix: 'LIB-SEC',
      },
    };

    const style = levelStyles[input.level];
    const id = `${style.prefix}-${Date.now().toString(36).toUpperCase()}`;
    const paragraphs = chapterBody
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);

    const chapter: LibraryBookChapter = {
      id: `${id.toLowerCase()}-ch1`,
      chapterNumber: 1,
      title: chapterTitle,
      estimatedMinutes: Math.max(5, Math.ceil(chapterBody.split(/\s+/).length / 90)),
      learningObjectives: [
        input.learningObjective?.trim() || `Master core syllabus concepts in ${subject} (${classRange}).`,
      ],
      content: paragraphs.length > 0 ? paragraphs : [chapterBody],
      keyTakeaway: `Review key definitions and complete practice exercises for ${chapterTitle}.`,
    };

    const newBook: LibraryBookRecord = {
      id,
      title,
      subtitle: input.subtitle?.trim() || `${subject} Syllabus Reader`,
      level: input.level,
      classRange,
      subject,
      syllabusCode:
        input.syllabusCode?.trim() ||
        `M2-${input.level.slice(0, 3).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`,
      author: actor.fullName,
      edition: input.aiCurated ? '2026 M2 Alpha AI Curated Edition' : '2026 Institutional Library Upload',
      accentGradient: style.gradient,
      badgeColor: style.badge,
      description: input.description.trim() || `Structured ${input.level} syllabus reading textbook for ${classRange}.`,
      chapters: [chapter],
      publishedByRole: actor.role,
      aiCurated: Boolean(input.aiCurated),
      aiRecommendationSummary: input.aiRecommendationSummary?.trim() || undefined,
      targetTenantId: input.targetTenantId || (actor.role === 'super_admin' ? 'global' : actor.tenantId),
      createdAt: new Date().toISOString(),
    };

    this.books.set(newBook.id, newBook);
    this.persistCustomBooks();

    // Mark linked or matching missing-book requests as uploaded
    const normalizedTitle = newBook.title.toLowerCase();
    for (const [reqId, req] of this.missingRequests.entries()) {
      const qLower = req.query.trim().toLowerCase();
      const matches =
        (linkedRequestId && reqId === linkedRequestId) ||
        ((req.status === 'pending' || req.status === 'ai_ready') &&
          (normalizedTitle.includes(qLower) || qLower.includes(normalizedTitle) || newBook.subject.toLowerCase().includes(qLower)));
      if (matches) {
        this.missingRequests.set(reqId, {
          ...req,
          status: 'uploaded',
          uploadedBookId: newBook.id,
          uploadedBookTitle: newBook.title,
          resolvedByName: actor.fullName,
          resolvedByRole: actor.role,
          updatedAt: new Date().toISOString(),
        });
      }
    }
    this.persistMissingRequests();

    this.auditEngine.logEvent(
      actor.tenantId || 'global',
      { id: actor.id, name: actor.fullName, role: actor.role },
      'LIBRARY_SYLLABUS_BOOK_PUBLISHED',
      'module',
      'MOD-13',
      `Published syllabus book '${newBook.title}' (${newBook.level.toUpperCase()} · ${newBook.classRange}) in M2 Alpha Library.`
    );

    this.connectivityDriver.dispatchSync({
      event: 'library:book_uploaded',
      sourceModule: 'MOD-13',
      targetModules: ['MOD-01', 'MOD-03'],
      tenantId: newBook.targetTenantId && newBook.targetTenantId !== 'global' ? newBook.targetTenantId : actor.tenantId || 'system',
      actorSession: actor,
      payload: {
        bookId: newBook.id,
        title: newBook.title,
        aiCurated: Boolean(newBook.aiCurated),
      },
    });

    this.notify();
    return newBook;
  }

  public getMissingBookRequests(tenantId?: string): LibraryMissingBookRequest[] {
    const all = Array.from(this.missingRequests.values());
    const filtered =
      tenantId && tenantId !== 'system'
        ? all.filter((r) => r.tenantId === tenantId)
        : all;
    return filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public async syncCatalogAndRequestsFromServer(actor: UserSession | null, tenantId?: string): Promise<void> {
    if (typeof window === 'undefined' || !actor) return;
    try {
      const qs = tenantId && tenantId !== 'system' ? `?tenantId=${encodeURIComponent(tenantId)}` : '';
      const [booksRes, reqRes] = await Promise.all([
        fetch(`/api/library/books${qs}`, { credentials: 'include' }),
        fetch(`/api/library/requests${qs}`, { credentials: 'include' }),
      ]);

      let changed = false;
      if (booksRes.ok) {
        const bData = await booksRes.json();
        if (Array.isArray(bData.books)) {
          for (const book of bData.books as LibraryBookRecord[]) {
            if (book && book.id && Array.isArray(book.chapters) && book.chapters.length > 0) {
              this.books.set(book.id, book);
              changed = true;
            }
          }
          if (bData.books.length > 0) {
            this.persistCustomBooks();
          }
        }
      }

      if (reqRes.ok) {
        const rData = await reqRes.json();
        if (Array.isArray(rData.requests)) {
          for (const req of rData.requests as LibraryMissingBookRequest[]) {
            if (req && req.id) {
              this.missingRequests.set(req.id, req);
              changed = true;
            }
          }
          if (rData.requests.length > 0) {
            this.persistMissingRequests();
          }
        }
      }

      if (changed) {
        this.notify();
      }
    } catch {
      // Offline/unit-test environments cleanly fall back to in-memory/localStorage state
    }
  }

  /**
   * Automatically notifies School Admin whenever a Teacher, Student, or Super Admin
   * searches M2 Alpha Library and finds no matching book.
   */
  public async reportMissingBookSearch(params: {
    query: string;
    level?: LibraryLevel | 'all';
    subject?: string;
    tenantId: TenantId;
    schoolName?: string;
    actor: UserSession;
  }): Promise<{ notified: boolean; request?: LibraryMissingBookRequest }> {
    const cleanQuery = params.query.trim();
    if (cleanQuery.length < 3 || !params.actor) {
      return { notified: false };
    }

    const normalized = cleanQuery.toLowerCase();
    const dedupeKey = `${params.tenantId}:${params.actor.id}:${normalized}`;
    if (this.reportedSearchKeys.has(dedupeKey)) {
      const existing = Array.from(this.missingRequests.values()).find(
        (r) =>
          r.tenantId === params.tenantId &&
          r.query.trim().toLowerCase() === normalized &&
          (r.status === 'pending' || r.status === 'ai_ready')
      );
      if (existing) {
        return { notified: false, request: existing };
      }
    }
    this.reportedSearchKeys.add(dedupeKey);

    const now = new Date().toISOString();
    let entry: LibraryMissingBookRequest = {
      id: `libreq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: params.tenantId,
      schoolName: params.schoolName,
      query: cleanQuery,
      level: params.level || 'all',
      subject: params.subject && params.subject !== 'All' ? params.subject : undefined,
      requestedById: params.actor.id,
      requestedByName: params.actor.fullName,
      requestedByRole: params.actor.role,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    if (typeof window !== 'undefined') {
      try {
        const csrfToken = await this.getCsrfTokenForFetch();
        const res = await fetch('/api/library/requests', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
          },
          body: JSON.stringify({
            tenantId: params.tenantId,
            schoolName: params.schoolName,
            query: cleanQuery,
            level: params.level || 'all',
            subject: params.subject,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.request?.id) {
            entry = data.request;
          }
        }
      } catch {
        // Keep local request when offline
      }
    }

    this.missingRequests.set(entry.id, entry);
    this.persistMissingRequests();

    const roleLabel =
      params.actor.role === 'teacher'
        ? 'Teacher'
        : params.actor.role === 'student'
        ? 'Student'
        : params.actor.role === 'super_admin'
        ? 'Super Admin'
        : params.actor.role;

    this.visibilityEngine.addNotification({
      tenantId: params.tenantId,
      title: 'Missing Library Book Request',
      message: `${roleLabel} (${params.actor.fullName}) searched M2 Library for "${cleanQuery}" and found no match. Review or let M2 Alpha AI recommend it for 1-click upload.`,
      type: 'warning',
      isActionable: true,
      actionLabel: 'Open M2 Alpha AI Upload',
    });

    this.connectivityDriver.dispatchSync({
      event: 'library:book_requested',
      sourceModule: 'MOD-13',
      targetModules: ['MOD-01'],
      tenantId: params.tenantId,
      actorSession: params.actor,
      payload: {
        requestId: entry.id,
        query: entry.query,
        requestedByRole: entry.requestedByRole,
      },
    });

    this.notify();
    return { notified: true, request: entry };
  }

  /**
   * Calls server-side M2 Alpha AI (Gemini) to auto-search and recommend a book before single-click upload.
   * Strictly restricted to School Admin and Super Admin.
   */
  public async requestAlphaAiRecommendation(
    params: {
      query: string;
      level?: LibraryLevel | 'all';
      subject?: string;
      requestId?: string;
      allowAiSearch: boolean;
      tenantId?: TenantId;
    },
    actor: UserSession
  ): Promise<LibraryAiBookRecommendation> {
    if (!this.canUseAlphaAi(actor)) {
      throw new Error(
        'Forbidden: M2 Alpha AI book search & recommendation works only for School Admin and Super Admin.'
      );
    }
    if (!params.allowAiSearch) {
      throw new Error('Please enable "Allow M2 Alpha AI Auto-Search" before running AI recommendations.');
    }

    const csrfToken = await this.getCsrfTokenForFetch();
    const res = await fetch('/api/library/alpha-ai/recommend', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
      },
      body: JSON.stringify({
        query: params.query.trim(),
        level: params.level || 'all',
        subject: params.subject,
        requestId: params.requestId,
        allowAiSearch: params.allowAiSearch,
        tenantId: params.tenantId || actor.tenantId,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.recommendation) {
      throw new Error(
        data.error || `M2 Alpha AI could not generate a recommendation (HTTP ${res.status}).`
      );
    }

    const recommendation = data.recommendation as LibraryAiBookRecommendation;
    if (params.requestId && this.missingRequests.has(params.requestId)) {
      const existing = this.missingRequests.get(params.requestId)!;
      this.missingRequests.set(params.requestId, {
        ...existing,
        status: 'ai_ready',
        aiRecommendation: recommendation,
        updatedAt: new Date().toISOString(),
      });
      this.persistMissingRequests();
    }

    this.connectivityDriver.dispatchSync({
      event: 'library:ai_recommended',
      sourceModule: 'MOD-13',
      targetModules: ['MOD-01'],
      tenantId: params.tenantId || actor.tenantId || 'system',
      actorSession: actor,
      payload: {
        query: recommendation.query,
        title: recommendation.title,
        requestId: params.requestId,
      },
    });

    this.notify();
    return recommendation;
  }

  /**
   * Publishes a book locally AND persists it to the server catalog in one click.
   * Strictly restricted to School Admin and Super Admin.
   */
  public async uploadBookWithSingleClick(
    input: {
      title: string;
      subtitle?: string;
      level: LibraryLevel;
      classRange: string;
      subject: string;
      syllabusCode?: string;
      description: string;
      chapterTitle: string;
      chapterBody: string;
      learningObjective?: string;
      aiCurated?: boolean;
      aiRecommendationSummary?: string;
      targetTenantId?: TenantId | 'global';
    },
    actor: UserSession,
    linkedRequestId?: string
  ): Promise<LibraryBookRecord> {
    if (!this.canPublishBooks(actor)) {
      throw new Error('Unauthorized: Only School Admin and Super Admin can upload new books to M2 Alpha Library.');
    }

    if (typeof window !== 'undefined') {
      const csrfToken = await this.getCsrfTokenForFetch();
      const res = await fetch('/api/library/books', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
        },
        body: JSON.stringify({
          ...input,
          tenantId: input.targetTenantId || (actor.role === 'super_admin' ? 'global' : actor.tenantId),
          requestId: linkedRequestId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.book) {
        throw new Error(data.error || `Failed to upload book to server library (HTTP ${res.status}).`);
      }

      const serverBook = data.book as LibraryBookRecord;
      this.books.set(serverBook.id, serverBook);
      this.persistCustomBooks();

      if (Array.isArray(data.resolvedRequests)) {
        for (const req of data.resolvedRequests as LibraryMissingBookRequest[]) {
          this.missingRequests.set(req.id, req);
        }
        this.persistMissingRequests();
      } else if (linkedRequestId && this.missingRequests.has(linkedRequestId)) {
        const prev = this.missingRequests.get(linkedRequestId)!;
        this.missingRequests.set(linkedRequestId, {
          ...prev,
          status: 'uploaded',
          uploadedBookId: serverBook.id,
          uploadedBookTitle: serverBook.title,
          resolvedByName: actor.fullName,
          resolvedByRole: actor.role,
          updatedAt: new Date().toISOString(),
        });
        this.persistMissingRequests();
      }

      this.connectivityDriver.dispatchSync({
        event: 'library:book_uploaded',
        sourceModule: 'MOD-13',
        targetModules: ['MOD-01', 'MOD-03'],
        tenantId:
          serverBook.targetTenantId && serverBook.targetTenantId !== 'global'
            ? serverBook.targetTenantId
            : actor.tenantId || 'system',
        actorSession: actor,
        payload: { bookId: serverBook.id, title: serverBook.title, aiCurated: Boolean(serverBook.aiCurated) },
      });

      this.notify();
      return serverBook;
    }

    return this.publishSyllabusBook(input, actor, linkedRequestId);
  }

  public async dismissMissingBookRequest(requestId: string, actor: UserSession): Promise<void> {
    if (!this.canPublishBooks(actor)) {
      throw new Error('Unauthorized: Only School Admin and Super Admin can manage library requests.');
    }
    const existing = this.missingRequests.get(requestId);
    if (existing) {
      this.missingRequests.set(requestId, {
        ...existing,
        status: 'dismissed',
        resolvedByName: actor.fullName,
        resolvedByRole: actor.role,
        updatedAt: new Date().toISOString(),
      });
      this.persistMissingRequests();
    }

    if (typeof window !== 'undefined') {
      try {
        const csrfToken = await this.getCsrfTokenForFetch();
        await fetch(`/api/library/requests/${encodeURIComponent(requestId)}/dismiss`, {
          method: 'PATCH',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
          },
        });
      } catch {
        // Local update already applied
      }
    }
    this.notify();
  }

  /**
   * Provides read-only M2 Alpha AI helper insights for Teacher & Student dashboards
   * and actionable pending request counts for School Admin & Super Admin.
   */
  public getDashboardAiSupportSummary(actor: UserSession | null, tenantId: TenantId) {
    const allBooks = this.getAllBooks();
    const aiCuratedBooks = allBooks.filter((b) => b.aiCurated || b.publishedByRole === 'school_admin' || b.publishedByRole === 'super_admin');
    const tenantRequests = this.getMissingBookRequests(actor?.role === 'super_admin' ? undefined : tenantId);
    const pendingAdminRequests = tenantRequests.filter((r) => r.status === 'pending' || r.status === 'ai_ready');
    const myRequests = actor
      ? tenantRequests.filter((r) => r.requestedById === actor.id && r.status !== 'dismissed')
      : [];

    return {
      aiCuratedBooks: aiCuratedBooks.slice(0, 6),
      recommendedForReaders: allBooks.slice(0, 4),
      pendingAdminRequests,
      myRequests,
    };
  }

  public getStats() {
    const all = this.getAllBooks();
    return {
      totalBooks: all.length,
      nurseryBooks: all.filter((b) => b.level === 'nursery').length,
      primaryBooks: all.filter((b) => b.level === 'primary').length,
      secondaryBooks: all.filter((b) => b.level === 'secondary').length,
      totalChapters: all.reduce((sum, b) => sum + b.chapters.length, 0),
    };
  }

  /**
   * Bridge helper for M2 Global Knowledge & Intelligence client API calls.
   * Ensures CSRF token propagation and clean error extraction without duplicating services.
   */
  public async fetchGlobalKnowledge<T = any>(
    endpoint: string,
    options: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: any } = {}
  ): Promise<T> {
    const method = options.method || 'GET';
    const headers: Record<string, string> = {};
    if (method !== 'GET') {
      headers['Content-Type'] = 'application/json';
      const csrfToken = await this.getCsrfTokenForFetch();
      if (csrfToken) {
        headers['X-CSRF-Token'] = csrfToken;
      }
    }
    const res = await fetch(endpoint, {
      method,
      credentials: 'include',
      headers,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `Global Knowledge request failed (${res.status})`);
    }
    return data as T;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (err) {
        console.error('[M2AlphaLibraryEngine] Listener error', err);
      }
    }
  }
}

export const libraryEngine = M2AlphaLibraryEngine.getInstance();
