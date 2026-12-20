/* Typing Master – default game content.
   Everything here can be edited, added to or replaced from the Admin Panel (admin.html) without touching code.
   The admin's published copy is stored in this browser (or in Supabase when configured) and overrides these defaults. */
window.TM = window.TM || {};
TM.DEFAULT_CONTENT = {
  version: 1,

  words: {
    beginner: ['the', 'and', 'cat', 'dog', 'sun', 'run', 'sit', 'fun', 'red', 'big', 'map', 'pen', 'cup', 'hat', 'bed', 'box', 'fish', 'bird', 'tree', 'book',
      'home', 'game', 'play', 'jump', 'milk', 'cake', 'rain', 'star', 'moon', 'blue', 'green', 'happy', 'water', 'apple', 'house', 'light', 'sleep', 'smile', 'chair', 'table',
      'hand', 'desk', 'ball', 'door', 'road', 'ship', 'kite', 'lamp', 'frog', 'duck', 'farm', 'rice', 'gold', 'ring', 'song', 'wind', 'snow', 'rose', 'leaf', 'king'],
    intermediate: ['keyboard', 'practice', 'finger', 'letter', 'button', 'simple', 'number', 'window', 'garden', 'friend', 'school', 'teacher', 'student', 'pencil', 'travel',
      'planet', 'rocket', 'animal', 'market', 'bridge', 'castle', 'kitchen', 'morning', 'evening', 'weather', 'journey', 'picture', 'library', 'science', 'history',
      'balance', 'capital', 'country', 'village', 'example', 'improve', 'message', 'quickly', 'careful', 'question', 'computer', 'language', 'sentence', 'exercise', 'mountain',
      'treasure', 'champion', 'surprise', 'together', 'remember'],
    advanced: ['accuracy', 'knowledge', 'beautiful', 'education', 'adventure', 'excellent', 'challenge', 'important', 'different', 'community', 'experience', 'technology',
      'concentrate', 'vocabulary', 'imagination', 'responsible', 'environment', 'information', 'opportunity', 'development', 'achievement', 'communication', 'determination',
      'extraordinary', 'encouragement', 'independence', 'measurement', 'organization', 'professional', 'relationship', 'perseverance', 'collaboration', 'investigation',
      'sustainability', 'transportation', 'understanding', 'international', 'congratulations', 'architecture', 'electricity']
  },

  sentences: {
    easy: ['The cat sat on the mat.', 'I like to play with my friends.', 'The sun is hot today.', 'We go to school in the morning.', 'My dog can run very fast.',
      'She has a red ball and a blue kite.', 'Birds sing in the green trees.', 'Please close the door.', 'I drink a glass of milk every day.', 'The moon is bright at night.',
      'We read a new book in class.', 'He likes to draw big pictures.', 'The fish swims in the pond.', 'It is time to sleep now.', 'Mom made a cake for my birthday.',
      'The bus stops near our house.', 'Rain makes the flowers grow.', 'Let us clean our room.', 'My father plants a tree.', 'The baby smiles at the bird.'],
    medium: ['Practice a little every day and your typing will improve quickly.', 'Keep your eyes on the screen and let your fingers find the keys.',
      'The old bridge crosses a calm blue lake near the village.', 'Our teacher asked us to write a short story about a brave knight.',
      'A good typist sits up straight and keeps both feet on the floor.', 'The train leaves the station at half past seven every morning.',
      'Scientists study the stars to learn how our universe began.', 'She packed apples, bread and water for the long mountain walk.',
      'Saving a little money each week can help you buy something special.', 'The library is a quiet place full of books, maps and ideas.',
      'When you make a mistake, slow down and try again calmly.', 'The museum shows paintings, old coins and a giant dinosaur skeleton.',
      'Fresh vegetables from the market make a healthy dinner.', 'Our team won the match because everyone worked together.',
      'Look at the home row: your fingers rest on A, S, D, F and J, K, L.'],
    hard: ['Accuracy matters more than speed; fast typing with many errors is not useful.', 'The committee announced, after a lengthy discussion, that the festival would continue.',
      'Renewable energy sources, such as wind and solar power, reduce pollution significantly.', 'Although the journey was exhausting, the explorers reached the summit by 4:30 p.m.',
      'Can you believe it? The quiet student solved the puzzle in just 37 seconds!', 'Her email (sent on 12/05) contained three questions, two links and one attachment.',
      'Responsible digital citizens protect their passwords and respect other people online.', '"Practice does not make perfect; perfect practice makes perfect," said the coach.',
      'The bridge, which was built in 1898, carries nearly 15,000 vehicles every single day.', 'Curiosity, patience and determination are the secret ingredients of every great discovery.',
      'Typing without looking at the keyboard is called touch typing, and it saves a lot of time.', 'Before submitting the report, check spelling, punctuation and the numbers twice.']
  },

  paragraphs: {
    easy: ['Every morning the sun comes up over the hills. Birds wake up and start to sing. Children eat breakfast and walk to school with their friends. It is a happy start to a new day.',
      'My family has a small garden behind our house. We grow tomatoes, carrots and mint. On weekends I water the plants and pick the ripe vegetables. Food from our own garden tastes the best.',
      'Typing is a useful skill. When you learn to type, you can write stories, send messages and do homework faster. Start slowly, keep your fingers on the home row and practise a little every day.',
      'The library in our town is big and quiet. It has books about animals, space, history and sports. I like to sit near the window and read adventure stories until the sun goes down.'],
    medium: ['Touch typing means typing without looking at the keys. Each finger is responsible for a small group of keys, and the thumbs press the space bar. At first it feels slow, but after a few weeks the movements become automatic and your speed grows naturally.',
      'The old bridge outside the village was built more than a hundred years ago. Every evening, people walk across it to watch the sunset reflect on the calm water. Fishermen tie their boats below, and children throw small stones to see the ripples spread.',
      'Our class planned a science fair to show what we had learned this year. Some students built simple robots, others grew crystals, and one group made a model of the solar system. Parents and teachers asked many questions, and everyone felt proud of their work.',
      'Space explorers have always been curious about the Moon. It is the only place beyond Earth where humans have walked. The Moon has no air, no weather and no water that flows, so the footprints left there long ago are still visible today.'],
    hard: ['Communication has changed dramatically over the last century. Letters that once took weeks to arrive have been replaced by emails, messages and video calls that travel around the world in seconds. Yet the ability to write clearly, accurately and kindly remains as valuable as ever; technology only changes how quickly our words are delivered.',
      'Learning a new skill requires deliberate practice: short, focused sessions with a clear goal, honest feedback and steady repetition. Typists who measure both speed (words per minute) and accuracy (percentage of correct keystrokes) improve faster, because they can see exactly which keys, fingers and habits need attention.',
      'At 6:45 a.m. the expedition left base camp. The temperature was -12 degrees, the wind was strong, and the path was covered with fresh snow. After nine hours of climbing, the team of five reached the summit at 3:50 p.m., planted a small flag and celebrated with warm tea.',
      'Cities around the world are investing in cleaner transportation. Electric buses, protected bicycle lanes and reliable trains reduce traffic and air pollution. When public transport is safe, affordable and frequent, people choose it willingly, which benefits their health, their wallets and the environment.']
  },

  vocabulary: [
    { word: 'brave', meaning: 'ready to face danger or pain', example: 'The brave firefighter saved the kitten.' },
    { word: 'curious', meaning: 'wanting to know or learn something', example: 'A curious child asks many questions.' },
    { word: 'gentle', meaning: 'kind and calm, not rough', example: 'Be gentle with the small puppy.' },
    { word: 'journey', meaning: 'a trip from one place to another', example: 'Our journey to the mountains took six hours.' },
    { word: 'improve', meaning: 'to become better', example: 'Daily practice will improve your typing.' },
    { word: 'accurate', meaning: 'correct and without mistakes', example: 'Her answers were quick and accurate.' },
    { word: 'patient', meaning: 'able to wait calmly', example: 'A patient teacher explains things twice.' },
    { word: 'enormous', meaning: 'very large', example: 'The whale is an enormous animal.' },
    { word: 'fragile', meaning: 'easily broken', example: 'Carry the fragile glass carefully.' },
    { word: 'generous', meaning: 'happy to give and share', example: 'He was generous with his snacks.' },
    { word: 'honest', meaning: 'telling the truth', example: 'An honest player follows the rules.' },
    { word: 'ancient', meaning: 'very old', example: 'We visited an ancient castle.' },
    { word: 'discover', meaning: 'to find something for the first time', example: 'Scientists discover new species every year.' },
    { word: 'protect', meaning: 'to keep safe from harm', example: 'Helmets protect our heads.' },
    { word: 'confident', meaning: 'sure about your own abilities', example: 'She felt confident before the race.' },
    { word: 'focus', meaning: 'to give all your attention to one thing', example: 'Focus on accuracy first, then speed.' },
    { word: 'habit', meaning: 'something you do regularly', example: 'Reading every night is a good habit.' },
    { word: 'precise', meaning: 'exact and careful', example: 'Use precise measurements in science.' },
    { word: 'rapid', meaning: 'very fast', example: 'The river has a rapid current.' },
    { word: 'creative', meaning: 'good at making new ideas', example: 'A creative student designed the poster.' },
    { word: 'challenge', meaning: 'a difficult task that tests you', example: 'The puzzle was a fun challenge.' },
    { word: 'victory', meaning: 'winning a game or fight', example: 'The team celebrated their victory.' },
    { word: 'harmony', meaning: 'working together peacefully', example: 'The choir sang in perfect harmony.' },
    { word: 'explore', meaning: 'to travel through a place to learn about it', example: 'Let us explore the forest trail.' }
  ],

  /* English learning course. Each unit unlocks after the previous one is passed (accuracy and speed targets). */
  learn: [
    { id: 'alpha', title: 'Alphabet A–Z', icon: '1f4da', target: { acc: 90, wpm: 5 }, lessons: [
      { title: 'a to m', text: 'a b c d e f g h i j k l m a b c d e f g h i j k l m' },
      { title: 'n to z', text: 'n o p q r s t u v w x y z n o p q r s t u v w x y z' },
      { title: 'Whole alphabet', text: 'a b c d e f g h i j k l m n o p q r s t u v w x y z' } ] },
    { id: 'capitals', title: 'Capital letters', icon: '1f451', target: { acc: 90, wpm: 6 }, lessons: [
      { title: 'Big letters', text: 'A B C D E F G H I J K L M N O P Q R S T U V W X Y Z' },
      { title: 'Names', text: 'Ali Sara Omar Hina London Paris Karachi Lahore Tokyo Cairo' },
      { title: 'Sentences', text: 'My name is Adam. I live in Lahore. We love Pakistan and the World.' } ] },
    { id: 'words', title: 'Common words', icon: '2328', target: { acc: 90, wpm: 10 }, lessons: [
      { title: 'Short words', text: 'the and you are was for his her can all one two out day get has him how man new now old see way who boy' },
      { title: 'Everyday words', text: 'about after again could every first found great house large learn never other place right small sound spell still study their there these thing think three water where which world would write' },
      { title: 'Action words', text: 'run jump swim read write play sing draw climb build carry listen speak smile help share think dream' } ] },
    { id: 'vocab', title: 'Vocabulary builder', icon: '1f9e0', target: { acc: 90, wpm: 10 }, vocab: true, lessons: [
      { title: 'Words 1–8', range: [0, 8] }, { title: 'Words 9–16', range: [8, 16] }, { title: 'Words 17–24', range: [16, 24] } ] },
    { id: 'easy', title: 'Easy sentences', icon: '1f389', target: { acc: 92, wpm: 12 }, lessons: [
      { title: 'Sentences 1', src: ['sentences', 'easy', 0, 4] }, { title: 'Sentences 2', src: ['sentences', 'easy', 4, 8] }, { title: 'Sentences 3', src: ['sentences', 'easy', 8, 12] } ] },
    { id: 'punct', title: 'Punctuation', icon: '1f3af', target: { acc: 90, wpm: 10 }, lessons: [
      { title: 'Full stops & commas', text: 'Yes, I can. No, thank you. First, wash. Next, dry. Finally, rest.' },
      { title: 'Questions & exclamations', text: 'How are you? I am fine! Where is it? Here it is! What a day!' },
      { title: 'Quotes & apostrophes', text: 'It\'s my book. "Hello," she said. Don\'t run! "Wait," he called.' } ] },
    { id: 'numbers', title: 'Numbers', icon: '1f4af', target: { acc: 90, wpm: 8 }, lessons: [
      { title: 'Digits', text: '1 2 3 4 5 6 7 8 9 0 10 20 30 40 50 60 70 80 90 100' },
      { title: 'Mixed numbers', text: '12 34 56 78 90 2026 365 24 7 1000 45 67 89 13 31' },
      { title: 'Numbers in text', text: 'I have 3 cats, 2 dogs and 15 fish. The bus leaves at 7:30 and arrives at 9:15.' } ] },
    { id: 'special', title: 'Special characters', icon: '26a1', target: { acc: 85, wpm: 6 }, lessons: [
      { title: 'Symbols 1', text: '@ # $ % & * ( ) - _ = + @ # $ % & * ( )' },
      { title: 'Symbols 2', text: '[ ] { } ; : / ? < > ! ~ | [ ] { } ; : / ?' },
      { title: 'Real use', text: 'Email me: hello@school.org #typing 50% off! (today only) 2+2=4 a/b' } ] },
    { id: 'advanced', title: 'Advanced sentences', icon: '1f525', target: { acc: 92, wpm: 18 }, lessons: [
      { title: 'Advanced 1', src: ['sentences', 'hard', 0, 3] }, { title: 'Advanced 2', src: ['sentences', 'hard', 3, 6] }, { title: 'Advanced 3', src: ['sentences', 'hard', 6, 9] } ] },
    { id: 'paras', title: 'Paragraph typing', icon: '1f3c6', target: { acc: 93, wpm: 20 }, lessons: [
      { title: 'Paragraph 1', src: ['paragraphs', 'easy', 0, 1] }, { title: 'Paragraph 2', src: ['paragraphs', 'medium', 0, 1] }, { title: 'Paragraph 3', src: ['paragraphs', 'hard', 1, 2] } ] }
  ],

  /* Touch-typing lessons (Finger Training). */
  fingerLessons: [
    { id: 'home', group: 'Rows', title: 'Home row', keys: 'asdfjkl;', text: 'asdf jkl; fdsa ;lkj sad lad fall ask flask dad all jak lass' },
    { id: 'home2', group: 'Rows', title: 'Home row words', keys: 'asdfghjkl;', text: 'glad flash gash half sash dash lash hall jag fad gal salad' },
    { id: 'upper', group: 'Rows', title: 'Upper row', keys: 'qwertyuiop', text: 'qwer tyui op were type quit pour your tire rope trip quote' },
    { id: 'bottom', group: 'Rows', title: 'Bottom row', keys: 'zxcvbnm,./', text: 'zxcv bnm, ./ van box mix cab zen buzz numb comb, vex. zinc' },
    { id: 'number', group: 'Rows', title: 'Number row', keys: '1234567890', text: '1234 5678 90 12 34 56 78 90 2026 1984 365 707 1001' },
    { id: 'special', group: 'Rows', title: 'Special characters', keys: '!@#$%^&*()-=[];\',./', text: '! @ # $ % ^ & * ( ) - = [ ] ; \' , . / ?' },
    { id: 'left', group: 'Hands', title: 'Left hand', keys: 'qwertasdfgzxcvb', text: 'we were at a fast street tea bed cart sweater exact draft' },
    { id: 'right', group: 'Hands', title: 'Right hand', keys: 'yuiophjkl;nm,.', text: 'you look up hum lip pink milk only hook pupil mink oily' },
    { id: 'lpinky', group: 'Fingers', title: 'Left pinky', keys: 'qaz', text: 'qaz zaq aqa zaz qqa aaz qaza azaq' },
    { id: 'lring', group: 'Fingers', title: 'Left ring', keys: 'wsx', text: 'wsx xsw sws wxw xss wsw swxs xwsx' },
    { id: 'lmiddle', group: 'Fingers', title: 'Left middle', keys: 'edc', text: 'edc cde ded cec ede dcd eced cede' },
    { id: 'lindex', group: 'Fingers', title: 'Left index', keys: 'rfvtgb', text: 'rfv tgb vfr bgt fgf rtr vbv grf tbv' },
    { id: 'rindex', group: 'Fingers', title: 'Right index', keys: 'yhnujm', text: 'yhn ujm mju nhy jhj uyu mnm hum jun' },
    { id: 'rmiddle', group: 'Fingers', title: 'Right middle', keys: 'ik,', text: 'ik, ,ki kik i,i kki ,ik ik,k kik,' },
    { id: 'rring', group: 'Fingers', title: 'Right ring', keys: 'ol.', text: 'ol. .lo lol o.o llo .ol ol.l lol.' },
    { id: 'rpinky', group: 'Fingers', title: 'Right pinky', keys: 'p;/', text: 'p;/ /;p p;p ;/; pp; /p; ;p/p p;p' },
    { id: 'thumbs', group: 'Fingers', title: 'Thumbs (space bar)', keys: ' ', text: 'a s d f j k l a s d f j k l a s d f' }
  ],

  daily: [],          // admin can set a fixed text for a date: { date: 'YYYY-MM-DD', text: '...', coins: 50, xp: 100 }
  announcements: [],  // { id, text, type: 'info'|'event', active: true }

  achievements: [
    { id: 'first', title: 'First Keys', desc: 'Finish your first game', icon: '1f389', rule: 'games>=1', coins: 20 },
    { id: 'ten', title: 'Getting Warm', desc: 'Finish 10 games', icon: '1f525', rule: 'games>=10', coins: 50 },
    { id: 'fifty', title: 'Dedicated', desc: 'Finish 50 games', icon: '1f48e', rule: 'games>=50', coins: 150 },
    { id: 'w20', title: 'Steady Hands', desc: 'Reach 20 WPM', icon: '2328', rule: 'bestWpm>=20', coins: 25 },
    { id: 'w40', title: 'Speedy', desc: 'Reach 40 WPM', icon: '26a1', rule: 'bestWpm>=40', coins: 60 },
    { id: 'w60', title: 'Lightning Fingers', desc: 'Reach 60 WPM', icon: '1f680', rule: 'bestWpm>=60', coins: 120 },
    { id: 'w80', title: 'Typing Master', desc: 'Reach 80 WPM', icon: '1f451', rule: 'bestWpm>=80', coins: 250 },
    { id: 'acc100', title: 'Perfectionist', desc: '100% accuracy in a game of 50+ characters', icon: '1f4af', rule: 'perfect>=1', coins: 60 },
    { id: 'rain25', title: 'Rain Catcher', desc: 'Score 25 words in Word Rain', icon: '1f308', rule: 'rainWords>=25', coins: 60 },
    { id: 'race1', title: 'Checkered Flag', desc: 'Win a race', icon: '1f3c1', rule: 'raceWins>=1', coins: 40 },
    { id: 'daily3', title: 'Habit Builder', desc: 'Daily streak of 3 days', icon: '1f4c5', rule: 'dailyStreak>=3', coins: 80 },
    { id: 'finger5', title: 'Touch Typist', desc: 'Complete 5 finger lessons', icon: '1f590', rule: 'fingerDone>=5', coins: 70 },
    { id: 'learn3', title: 'Scholar', desc: 'Pass 3 English units', icon: '1f4da', rule: 'learnUnits>=3', coins: 80 },
    { id: 'level10', title: 'Rising Star', desc: 'Reach level 10', icon: '2b50', rule: 'level>=10', coins: 100 },
    { id: 'level25', title: 'Veteran', desc: 'Reach level 25', icon: '1f3c5', rule: 'level>=25', coins: 250 },
    { id: 'chars10k', title: 'Marathon', desc: 'Type 10,000 characters', icon: '1f3c6', rule: 'chars>=10000', coins: 150 },
    { id: 'endless', title: 'Endless Spirit', desc: 'Reach x5 multiplier in Endless', icon: '1f48e', rule: 'maxMult>=5', coins: 80 },
    { id: 'multi', title: 'Rival', desc: 'Finish a multiplayer race', icon: '1f697', rule: 'mpRaces>=1', coins: 60 }
  ],

  themes: [
    { id: 'neon', name: 'Neon Night', price: 0, level: 1, colors: { bg: '#0b1026', panel: '#141b3d', accent: '#3fd2ff', accent2: '#8b5cf6', text: '#e8ecff' } },
    { id: 'purple', name: 'Cyber Purple', price: 150, level: 3, colors: { bg: '#120a24', panel: '#1f1240', accent: '#c084fc', accent2: '#22d3ee', text: '#f3e8ff' } },
    { id: 'ocean', name: 'Deep Ocean', price: 200, level: 5, colors: { bg: '#04172a', panel: '#0a2540', accent: '#2dd4bf', accent2: '#3b82f6', text: '#e0f2fe' } },
    { id: 'sunset', name: 'Sunset Drive', price: 300, level: 8, colors: { bg: '#1c0f1f', panel: '#2d1530', accent: '#fb923c', accent2: '#f43f5e', text: '#fff1e6' } },
    { id: 'matrix', name: 'Matrix', price: 400, level: 12, colors: { bg: '#020c05', panel: '#06180c', accent: '#22c55e', accent2: '#a3e635', text: '#dcfce7' } }
  ],
  keyboards: [
    { id: 'classic', name: 'Classic Dark', price: 0, level: 1 },
    { id: 'neon', name: 'Neon RGB', price: 120, level: 2 },
    { id: 'glass', name: 'Frosted Glass', price: 200, level: 6 },
    { id: 'retro', name: 'Retro Beige', price: 250, level: 9 },
    { id: 'mech', name: 'Mechanical Pro', price: 350, level: 15 }
  ],
  cars: [
    { id: 'race', name: 'Formula Racer', emoji: '1f3ce', price: 0, level: 1 },
    { id: 'red', name: 'City Red', emoji: '1f697', price: 80, level: 1 },
    { id: 'blue', name: 'Blue SUV', emoji: '1f699', price: 120, level: 3 },
    { id: 'taxi', name: 'Taxi', emoji: '1f695', price: 160, level: 5 },
    { id: 'police', name: 'Police', emoji: '1f693', price: 240, level: 8 },
    { id: 'ambulance', name: 'Ambulance', emoji: '1f691', price: 300, level: 11 },
    { id: 'fire', name: 'Fire Truck', emoji: '1f692', price: 400, level: 15 }
  ],
  tracks: [
    { id: 'bridge', name: 'Lake Bridge', img: 'assets/img/road-bridge.jpg' },
    { id: 'park', name: 'City Park', img: 'assets/img/park.jpg' },
    { id: 'castle', name: 'Royal Night', img: 'assets/img/castle-night.jpg' },
    { id: 'space', name: 'Milky Way', img: 'assets/img/space-milkyway.jpg' }
  ],

  /* Game settings managed by the admin. */
  settings: {
    modes: {
      practice: { enabled: true }, rain: { enabled: true, speed: 1, lives: 5, spawn: 1.6 }, race: { enabled: true, paceWpm: 35, length: 'medium' },
      time: { enabled: true, durations: [30, 60, 120] }, sentence: { enabled: true, count: 5 }, paragraph: { enabled: true },
      endless: { enabled: true, multiplierStep: 5 }, finger: { enabled: true }, daily: { enabled: true, coins: 50, xp: 120 }, multi: { enabled: true, maxPlayers: 6 }
    },
    difficulty: { beginner: 1, intermediate: 1.25, advanced: 1.6 },
    rewards: { xpPerChar: 0.5, coinPerWord: 0.2, accuracyBonus: 25, bestBonus: 30, dailyLogin: [10, 15, 20, 25, 30, 40, 60] },
    levels: { count: 100, base: 100, step: 30 },
    missions: [
      { id: 'games3', title: 'Finish 3 games', goal: 3, stat: 'games', coins: 30 },
      { id: 'chars800', title: 'Type 800 characters', goal: 800, stat: 'chars', coins: 30 },
      { id: 'acc95', title: 'Score 95% accuracy in a game', goal: 1, stat: 'acc95', coins: 40 },
      { id: 'wpm30', title: 'Reach 30 WPM in a game', goal: 1, stat: 'wpm30', coins: 40 }
    ],
    audio: { sfx: 0.6, music: 0.25, musicOn: false, keySound: 'click' },
    playerDefaults: { showKeyboard: true, showHands: true, strict: false, fontSize: 30, caret: 'line' },
    defaultTheme: 'neon', customColors: null
  }
};
