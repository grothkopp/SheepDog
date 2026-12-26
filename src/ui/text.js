// German and English. Place names stay Irish.
export const T = {
  de: {
    places: {
      meadow: ['Gort an Cheo', 'Nebelwiese'], cliffs: ['Aill na bhFaoileán', 'Möwenklippe'], bridge: ['An Droichead Beag', 'Die kleine Brücke'],
      strand: ['An Trá Bhán', 'Der weiße Strand'], ceann: ['An Ceann Mór', 'Die Landzunge'], home: ['Abhaile', 'Heimwärts'],
    },
    season: { spring: 'Frühling', summer: 'Sommer', late: 'Erntezeit', autumn: 'Herbst', winter: 'Winter' },
    time: { morning: 'Morgen', noon: 'Mittag', afternoon: 'Nachmittag' },
    when: (season, time) => ({ spring: 'Frühlings', summer: 'Sommer', late: 'Ernte', autumn: 'Herbst', winter: 'Winter' })[season] + ({ morning: 'morgen', noon: 'mittag', afternoon: 'nachmittag' })[time],
    goal: {
      'meadow-morning': 'Bring die Herde durch den Nebel in den Pferch.', 'meadow-noon': 'Über die Steinbrücke zum Feenring.', 'meadow-afternoon': 'Durch den Wald auf die Lichtung.',
      'cliffs-morning': 'Vom Kap an der Kante entlang zur Schafhürde.', 'cliffs-noon': 'Sammle alle und führ sie in den Steinring.', 'cliffs-afternoon': 'Hinter dem Ring hinaus auf die Landspitze.',
      'strand-morning': 'Den Strand entlang, durch den Walbogen zum Klee.', 'strand-noon': 'Bei Ebbe hinüber auf die Insel, zum frischen Gras.', 'strand-afternoon': 'Zurück von der Insel, bevor das Wasser kommt.',
      'ceann-morning': 'Über den Bach zum Pferch am Hang. Bailey bewacht das Stoppelfeld.', 'ceann-noon': 'Holt sie vom Hang, hinüber auf die Kleewiese am Meer.', 'ceann-afternoon': 'Leert die Felder, hinaus zum alten Baum.',
      'bridge-morning': 'Das Tal hinunter zur Wiese am See.', 'bridge-noon': 'Über die Brücke, zum Hof hinauf.', 'bridge-afternoon': 'Durchs Laub in den Buchenwald.',
      'home-morning': 'Hinaus zum Leuchtturm, in die erste Sonne.', 'home-noon': 'Es schneit. Führt sie hinunter in den Winterpferch.', 'home-afternoon': 'Hol sie von den Feldern. Zu Hause brennt schon Licht.',
    },
    sheep: 'Schafe', play: 'Losgehen', on: 'Weiter', resume: 'Weiter', restart: 'Neu beginnen', map: 'Zum Wegweiser', sound: 'Effekte', music: 'Musik', settings: 'Einstellungen',
    language: 'Sprache', album: 'Fotos', albumEmpty: 'Noch keine Fotos. Wenn dir unterwegs ein Tier begegnet, landet hier ein Bild davon.', close: 'Zurück',
    done: 'That’ll do, Pip.', doneTwo: 'That’ll do, you two.', doneSub: (n) => `Alle ${n} sind da.`, next: 'Nächster Weg', stay: 'Noch bleiben', rotate: 'Dreh dein Handy quer, dann ist mehr Himmel da.',
    loading: 'Der Nebel zieht auf …', pause: 'Pause', compass: 'Wo sind die anderen?', start: 'Antippen', control: 'Steuerung', steer: { direct: 'Schubs', finger: 'Finger zeigt', stick: 'Daumenstick' }, quality: 'Grafik', q: ['sparsam', 'mittel', 'schön'], picture: (p) => `Bild ${p.w} × ${p.h}, Display ${p.W} × ${p.H}, ${p.fps} Bilder/s`,
    lesson: {
      name: 'Einführung', show: 'zeigen', skip: 'Kann ich schon',
      watch: 'Wisch irgendwo über den Bildschirm. Das ist dein Kommando: Pip läuft in diese Richtung.', try: 'Jetzt du: Wisch in die Richtung, in die Pip laufen soll.',
      more: 'Und noch einmal woandershin. Je kräftiger der Wisch, desto schneller und weiter läuft er.',
      spot: 'Bring Pip in den Sonnenfleck. Finger auflegen hält ihn an.', good: 'Gut gemacht, ihr zwei. Jetzt zu den Schafen.',
    },
    hint: {
      nudge: 'Gib Pip mit dem Finger einen Schubs, egal wo. Je kräftiger, desto schneller und weiter läuft er.', hold: 'Finger auflegen hält ihn an. Neuer Schubs, neue Richtung.',
      stick: 'Schieb den Daumen dorthin, wo Pip hinlaufen soll.', move: 'Halte den Finger dorthin, wo Pip hinlaufen soll.', push: 'Geh von hinten an die Herde heran. Sie weicht dem Hund aus.', speed: 'Nah bei Pip schleicht er, weiter weg rennt er.',
      lost: 'Die Herde ist zurückgeblieben. Der weiße Punkt im Kompass zeigt, wo sie steht.',
      rest: 'Lass los, und Pip legt sich hin. Dann grasen sie wieder.', pen: 'Jetzt ruhig durchs Tor.', stray: 'Eins fehlt noch. Der Kompass zeigt, wo.', bark: 'Trödeln sie? Tipp kurz auf den Bildschirm, dann bellt Pip.',
      mate: 'Bailey sammelt die Verstreuten ein. Tipp Bailey an, um zu wechseln.',
      guard: 'Bailey hält Wache: An ihm läuft kein Schaf vorbei. Tipp ihn an, um ihn selbst zu führen.',
      park: 'Bring Bailey dorthin, wo kein Schaf durch soll. Dann tipp auf Pip, und Bailey bleibt dort liegen.',
      zoom: 'Mit zwei Fingern kannst du zoomen und dich umsehen.',
    },
    seen: { hare: 'Feldhase', gull: 'Silbermöwe', seal: 'Kegelrobbe', puffin: 'Papageitaucher', fox: 'Fuchs', donkey: 'Esel', heron: 'Graureiher', crow: 'Saatkrähe', wader: 'Strandläufer', starling: 'Starenschwarm', hooker: 'Galway Hooker', rainbow: 'Regenbogen', pip: 'Pip' },
  },
  en: {
    places: {
      meadow: ['Gort an Cheo', 'The misty field'], cliffs: ['Aill na bhFaoileán', 'Gull cliff'], bridge: ['An Droichead Beag', 'The little bridge'],
      strand: ['An Trá Bhán', 'The white strand'], ceann: ['An Ceann Mór', 'The headland'], home: ['Abhaile', 'Homeward'],
    },
    season: { spring: 'Spring', summer: 'Summer', late: 'Harvest time', autumn: 'Autumn', winter: 'Winter' },
    time: { morning: 'Morning', noon: 'Noon', afternoon: 'Afternoon' },
    when: (season, time) => `${({ spring: 'Spring', summer: 'Summer', late: 'Harvest', autumn: 'Autumn', winter: 'Winter' })[season]} ${time}`,
    goal: {
      'meadow-morning': 'Bring the flock through the mist to the pen.', 'meadow-noon': 'Over the stone bridge to the fairy ring.', 'meadow-afternoon': 'Through the wood to the clearing.',
      'cliffs-morning': 'From the headland along the edge to the sheepfold.', 'cliffs-noon': 'Gather them all and lead them into the stone ring.', 'cliffs-afternoon': 'Behind the ring and out to the headland.',
      'strand-morning': 'Along the beach, through the whalebone arch to the clover.', 'strand-noon': 'Cross to the island at low tide, for fresh grass.', 'strand-afternoon': 'Back from the island before the water comes.',
      'ceann-morning': 'Over the stream to the hill fold. Bailey guards the stubble field.', 'ceann-noon': 'Fetch them from the hill, across to the clover by the sea.', 'ceann-afternoon': 'Empty the fields, out to the old tree.',
      'bridge-morning': 'Down the valley to the meadow by the lough.', 'bridge-noon': 'Over the bridge and up to the farm.', 'bridge-afternoon': 'Through the fallen leaves into the beech wood.',
      'home-morning': 'Out to the lighthouse, into the first sun.', 'home-noon': 'It is snowing. Lead them down to the winter fold.', 'home-afternoon': 'Fetch them from the fields. The lights are on at home.',
    },
    sheep: 'sheep', play: 'Set off', on: 'Continue', resume: 'Continue', restart: 'Start again', map: 'To the signpost', sound: 'Effects', music: 'Music', settings: 'Settings',
    language: 'Language', album: 'Photos', albumEmpty: 'No photos yet. When you meet an animal on the way, a picture of it will appear here.', close: 'Back',
    done: 'That’ll do, Pip.', doneTwo: 'That’ll do, you two.', doneSub: (n) => `All ${n} are in.`, next: 'Next road', stay: 'Stay a while', rotate: 'Turn your phone sideways, there is more sky that way.',
    loading: 'The mist is coming in …', pause: 'Pause', compass: 'Where are the others?', start: 'Tap', control: 'Controls', steer: { direct: 'push', finger: 'point', stick: 'thumbstick' }, quality: 'Graphics', q: ['light', 'medium', 'pretty'], picture: (p) => `Picture ${p.w} × ${p.h}, display ${p.W} × ${p.H}, ${p.fps} per second`,
    lesson: {
      name: 'Introduction', show: 'show me', skip: 'I know this',
      watch: 'Swipe anywhere on the screen. That is your command: Pip runs that way.', try: 'Your turn: swipe the way Pip should run.',
      more: 'And once more, somewhere else. The stronger the swipe, the faster and further he runs.',
      spot: 'Bring Pip into the patch of sun. Putting a finger down stops him.', good: 'Well done, you two. Now for the sheep.',
    },
    hint: {
      nudge: 'Give Pip a push with your finger, anywhere. The stronger, the faster and further he runs.', hold: 'Put a finger down to stop him. New push, new direction.',
      stick: 'Push your thumb the way Pip should run.', move: 'Hold your finger where Pip should run.', push: 'Walk up behind the flock. They move away from the dog.', speed: 'Close to Pip he creeps, further away he runs.',
      lost: 'You have left the flock behind. The white dot on the compass shows where they are.',
      rest: 'Let go and Pip lies down. Then they graze again.', pen: 'Now gently through the gate.', stray: 'One is missing. The compass shows where.', bark: 'Dawdling? A quick tap anywhere makes Pip bark.',
      mate: 'Bailey rounds up the stragglers. Tap Bailey to swap dogs.',
      guard: 'Bailey is on guard: no sheep gets past him. Tap him to lead him yourself.',
      park: 'Take Bailey where no sheep should pass. Then tap Pip, and Bailey stays there on guard.',
      zoom: 'Use two fingers to zoom and look around.',
    },
    seen: { hare: 'Irish hare', gull: 'Herring gull', seal: 'Grey seal', puffin: 'Puffin', fox: 'Fox', donkey: 'Donkey', heron: 'Grey heron', crow: 'Rook', wader: 'Sanderling', starling: 'Starlings', hooker: 'Galway hooker', rainbow: 'Rainbow', pip: 'Pip' },
  },
};

let lang = 'en';
export const setLang = (l) => { lang = T[l] ? l : 'en'; document.documentElement.lang = lang; };
export const getLang = () => lang;
export const t = () => T[lang];
