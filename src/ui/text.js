// German and English. Place names stay Irish.
const T = {
  de: {
    places: {
      meadow: ['Gort an Cheo', 'Nebelwiese'], cliffs: ['Aill na bhFaoileán', 'Möwenklippe'], bridge: ['An Droichead Beag', 'Die kleine Brücke'],
      strand: ['An Trá Bhán', 'Der weiße Strand'], home: ['Abhaile', 'Heimwärts'],
    },
    goal: {
      meadow: 'Bring die Herde in den Pferch am Fluss.', cliffs: 'Sammle alle und führ sie in den Steinring.', bridge: 'Über die Brücke, zum Hof hinauf.',
      strand: 'Bei Ebbe hinüber auf die Insel, zum frischen Gras.', home: 'Hol sie von den Feldern. Zu Hause brennt schon Licht.',
    },
    sheep: 'Schafe', play: 'Losgehen', resume: 'Weiter', restart: 'Neu beginnen', map: 'Zum Wegweiser', sound: 'Geräusche', music: 'Musik', on: 'an', off: 'aus',
    language: 'Sprache', album: 'Fotos', albumEmpty: 'Noch keine Fotos. Wenn dir unterwegs ein Tier begegnet, landet hier ein Bild davon.', close: 'Zurück',
    done: 'That’ll do, Pip.', doneSub: (n) => `Alle ${n} sind da.`, next: 'Nächster Weg', stay: 'Noch bleiben', rotate: 'Dreh dein Handy quer, dann ist mehr Himmel da.',
    loading: 'Der Nebel zieht auf …', bark: 'Bellen', pause: 'Pause', compass: 'Wo sind die anderen?', start: 'Antippen', control: 'Steuerung', finger: 'Finger zeigt', stick: 'Daumenstick', quality: 'Grafik', q: ['sparsam', 'mittel', 'schön'],
    hint: {
      move: 'Halte den Finger dorthin, wo Pip hinlaufen soll.', push: 'Geh von hinten an die Herde heran. Sie weicht dem Hund aus.', speed: 'Nah bei Pip schleicht er, weiter weg rennt er.',
      rest: 'Lass los, und Pip legt sich hin. Dann grasen sie wieder.', pen: 'Jetzt ruhig durchs Tor.', stray: 'Eins fehlt noch. Der Kompass zeigt, wo.', bark: 'Trödeln sie? Einmal bellen hilft.',
      zoom: 'Mit zwei Fingern kannst du zoomen und dich umsehen.',
    },
    seen: { hare: 'Feldhase', gull: 'Silbermöwe', seal: 'Kegelrobbe', puffin: 'Papageitaucher', fox: 'Fuchs', donkey: 'Esel', heron: 'Graureiher', crow: 'Saatkrähe', wader: 'Strandläufer', starling: 'Starenschwarm', hooker: 'Galway Hooker', rainbow: 'Regenbogen', pip: 'Pip' },
  },
  en: {
    places: {
      meadow: ['Gort an Cheo', 'The misty field'], cliffs: ['Aill na bhFaoileán', 'Gull cliff'], bridge: ['An Droichead Beag', 'The little bridge'],
      strand: ['An Trá Bhán', 'The white strand'], home: ['Abhaile', 'Homeward'],
    },
    goal: {
      meadow: 'Bring the flock to the pen by the river.', cliffs: 'Gather them all and lead them into the stone ring.', bridge: 'Over the bridge and up to the farm.',
      strand: 'Cross to the island at low tide, for fresh grass.', home: 'Fetch them from the fields. The lights are on at home.',
    },
    sheep: 'sheep', play: 'Set off', resume: 'Continue', restart: 'Start again', map: 'To the signpost', sound: 'Sounds', music: 'Music', on: 'on', off: 'off',
    language: 'Language', album: 'Photos', albumEmpty: 'No photos yet. When you meet an animal on the way, a picture of it will appear here.', close: 'Back',
    done: 'That’ll do, Pip.', doneSub: (n) => `All ${n} are in.`, next: 'Next road', stay: 'Stay a while', rotate: 'Turn your phone sideways, there is more sky that way.',
    loading: 'The mist is coming in …', bark: 'Bark', pause: 'Pause', compass: 'Where are the others?', start: 'Tap', control: 'Controls', finger: 'point', stick: 'thumbstick', quality: 'Graphics', q: ['light', 'medium', 'pretty'],
    hint: {
      move: 'Hold your finger where Pip should run.', push: 'Walk up behind the flock. They move away from the dog.', speed: 'Close to Pip he creeps, further away he runs.',
      rest: 'Let go and Pip lies down. Then they graze again.', pen: 'Now gently through the gate.', stray: 'One is missing. The compass shows where.', bark: 'Dawdling? One bark helps.',
      zoom: 'Use two fingers to zoom and look around.',
    },
    seen: { hare: 'Irish hare', gull: 'Herring gull', seal: 'Grey seal', puffin: 'Puffin', fox: 'Fox', donkey: 'Donkey', heron: 'Grey heron', crow: 'Rook', wader: 'Sanderling', starling: 'Starlings', hooker: 'Galway hooker', rainbow: 'Rainbow', pip: 'Pip' },
  },
};

let lang = 'en';
export const setLang = (l) => { lang = T[l] ? l : 'en'; document.documentElement.lang = lang; };
export const getLang = () => lang;
export const t = () => T[lang];
