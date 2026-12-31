/* SOLSTICE — L'histoire : la voix, les choix, les souvenirs et les fins */
(function (global) {
  'use strict';

  const S = global.SOLSTICE;

  S.STORY = {
    // Une phrase par vague ordinaire (les boss parlent d'eux-mêmes). `null` = silence.
    lines: [
      // Cycle I : une voix prévenante
      'Tu es réveillé. Bien. Je commençais à m’inquiéter.', 'Ne pose pas de questions. Pare, c’est tout.', 'Tu te débrouilles mieux que la dernière fois.', 'Quelle dernière fois ? Oublie. Concentre-toi.', null,
      'C’est joli, ici. Tu ne trouves pas que c’est joli ?', 'Ils ne parlent pas. Ne leur parle pas non plus.', 'Je suis la seule à être restée. Souviens-t’en.', 'Quelqu’un aimait ces fleurs. Peu importe qui.', null,
      'L’eau te renvoie une image. Ce n’est pas la tienne.', 'Tu as compté les portes ? Il y en avait une de plus hier.', 'Chut. Ils répètent ton nom.', 'Tu trembles. C’est le froid. C’est forcément le froid.', null,
      'Tout ce métal, c’est toi qui l’as fondu. Tu ne t’en souviens pas ?', 'Ne t’arrête pas. Quand tu t’arrêtes, tu penses.', 'Chaque coup te ramène au même endroit.', 'Derrière lui, il y a la sortie. Je crois. J’ai dit ça souvent.', null,
      // Cycle II : la voix se contredit
      'Tu es réveillé. Bien. Je commençais à m’inquiéter.', 'Oui, nous sommes déjà passés ici. Non, je ne t’ai rien dit.', 'Combien de temps, à ton avis ? Moi, j’ai cessé de compter.', 'Regarde les aiguilles. Elles t’attendent pour avancer.', null,
      'Il y avait une autre voix, avant. Plus douce. Je l’ai fait taire.', 'Certains ne sont pas là. Tu l’as remarqué ?', 'Si tu en touches un et qu’il disparaît, ne me demande rien.', 'Je te protège. C’est pour ça que je te cache des choses.', null,
      'Ils ont ton visage. Frappe quand même.', 'Tu parles tout seul. Ça fait un moment.', 'Personne n’a parlé. Ni moi.', 'Tu entends cette sonnerie ? Ne réponds pas.', null,
      'Tu as construit tout ça pour ne pas ouvrir une porte.', 'Je ne suis pas ton ennemie. Je suis ce que tu as trouvé de mieux.', 'On peut rester ici. On est bien, ici.', 'Ne touche pas la poignée.', null,
      // Cycle III : la vérité remonte
      'Tu es réveillé. Cette fois, je n’étais pas inquiète.', 'Le téléphone a sonné sept fois. Tu as compté.', 'Une minute plus tôt, tu serais arrivé.', 'Personne ne t’en a voulu. Personne sauf toi.', null,
      'Elle disait que les étoiles étaient des fleurs qui n’osaient pas tomber.', 'Tu as laissé mourir le jardin. Exprès.', 'Elle riait, ce jour-là. Tu as gardé le reste, pas le rire.', 'Je peux tout effacer. Il suffit de me le demander.', null,
      'Regarde bien. C’est moi, dans la vitre. C’est toi.', 'J’ai ta voix depuis le début.', 'Je suis née cette nuit-là. Tu avais besoin que quelqu’un parle.', 'Si tu pars, je me tais pour toujours.', null,
      'Le soleil attend derrière. Il a toujours attendu.', 'Tu n’as pas besoin de me battre. Tu as besoin de m’entendre.', 'Encore quelques pas. J’ai peur. Tu as peur.', 'Quoi que tu choisisses, merci d’être venu jusqu’ici.', null,
    ],

    /* L'autre voix. Elle n'existe pas à la première partie : chaque fin découverte la laisse remonter un peu plus.
       [vague, nombre de fins déjà vues, texte] — elle remplace la phrase prévue pour cette vague. */
    other: [
      [12, 1, '… est-ce que tu m’entends ?'],
      [27, 1, 'Ils disent que ça aide, de te parler. Alors je te parle.'],
      [37, 2, 'J’ai rapporté tes affaires. Le ticket de train était encore dans ta poche.'],
      [43, 2, 'Je t’ai appelé sept fois, ce soir-là. Je t’en voulais d’être en retard.'],
      [48, 3, 'J’ai arrosé le jardin. Il y a une fleur que tu n’as jamais vue.'],
      [54, 3, 'Le bruit de la machine, on finit par ne plus l’entendre.'],
      [59, 4, 'Si tu es là, serre ma main. Même un peu. Je saurai.'],
    ],

    // La voix se souvient des parties précédentes : première vague, puis vague de la dernière chute
    returns: [
      'Tu es réveillé. Bien. Je commençais à m’inquiéter.',
      'Te revoilà. Je n’ai rien touché. Tout est comme tu l’as laissé.',
      'Encore toi. Encore moi. On forme une belle équipe.',
      'Tu reviens toujours. Tu ne te demandes jamais pourquoi ?',
      'Je t’ai entendu tomber. Je t’entends à chaque fois.',
    ],
    afterEnding: {
      nuit: 'Tu étais resté. Tu avais promis. Pourquoi es-tu debout ?',
      crepuscule: 'La porte, hier. Tu l’as ouverte. Ça n’a rien changé, tu vois.',
      aube: 'Tu étais parti. Il faisait jour. Pourquoi es-tu revenu dans le noir ?',
      nom: 'Tu as dit un nom. Ne le redis pas. Pas devant moi.',
      matin: 'Tu es sorti. Vraiment sorti. Ici, il ne reste que l’écho. Tu peux jouer, maintenant.',
    },
    fellHere: ['C’est ici que tu es tombé. Regarde, il reste la marque.', 'Cet endroit te connaît.', 'Tu ralentis. Tu te souviens de la dernière fois.'],
    trusting: 'Tu m’écoutes toujours. C’est reposant, quelqu’un qui écoute.',
    defiant: 'Tu ne m’écoutes jamais. Ça fait un moment que tu cherches la sortie, hein ?',

    // Vagues plongées dans le noir : seule la lumière du Gardien éclaire l'arène
    darkWaves: [28, 43, 56],
    // Le téléphone sonne : décrocher fait entendre un message, un nouveau à chaque partie
    phoneWave: 42,
    calls: [
      '« Tu es où ? Le dîner refroidit. Ce n’est pas grave. Rappelle-moi. »',
      '« C’est encore moi. Il pleut fort. Prends ton temps, d’accord ? »',
      '« … Bon. Je laisse la lumière allumée. »',
      '« Quelqu’un a décroché ton téléphone. Quelqu’un qui n’était pas toi. »',
      '« Je t’appelle juste pour entendre ton répondeur. Pour entendre ta voix. »',
    ],

    // Sous le titre, selon le chemin déjà parcouru
    titleLines: {
      fell: 'Elle t’attend, vague {wave}.',
      night: 'Il est tard. Tu peux dormir. L’observatoire ne bougera pas.',
      hour: 'Il est 23 h 47.',
      ended: 'Quelqu’un parle, de l’autre côté.',
      done: 'Le jardin va bien.',
    },

    // Répliques de circonstance
    phantom: ['Il n’y avait personne.', 'Tu frappes le vide.', 'Celui-là, c’était un souvenir.', 'Tu vois ? Tu ne peux te fier qu’à moi.'],
    wounded: ['Tu saignes. Ou bien c’est une image.', 'Laisse-toi tomber. Je te rattraperai.', 'Respire. Une fois. Encore.'],
    flawless: ['Pas une blessure. À qui veux-tu prouver quelque chose ?', 'Parfait. Ça ne changera rien à ce qui s’est passé.'],
    memory: 'Pose ça. S’il te plaît. Pose ça.',
    death: [
      'Dors. On recommencera.', 'Tu tombes toujours au même endroit.', 'Je t’avais dit de rester avec moi.',
      'Ce n’est pas la chute qui fait mal. C’est de se réveiller ici.', 'Encore. Je ne bouge pas, moi.', 'Tu voulais que ça s’arrête, ou que ça change ?',
    ],

    /* Après chaque boss, un dilemme. Écouter la voix renforce le Gardien et nourrit son doute ;
       lui résister soigne et l'éclaircit. Le doute fait apparaître des ennemis qui n'existent pas, et pèse sur la fin. */
    scenes: [
      { title: 'Une montre arrêtée', text: 'Dans la poitrine de l’Horloger, une petite montre. Elle indique 23 h 47. Tu connais cette heure.', heed: 'La jeter', heedText: '« Elle ne marche plus. Laisse. »', defy: 'La garder', defyText: 'Tu la glisses contre toi. Elle est tiède.' },
      { title: 'Une fleur intacte', text: 'Au milieu des pétales, une fleur que tu n’as pas plantée. Quelqu’un l’arrosait.', heed: 'La cueillir', heedText: '« Elle fanera de toute façon. »', defy: 'La laisser pousser', defyText: 'Tu verses ce qu’il te reste d’eau.' },
      { title: 'L’éclat de miroir', text: 'Dans l’éclat, derrière ton épaule, une silhouette. Quand tu te retournes, rien.', heed: 'Briser l’éclat', heedText: '« Tu es fatigué. C’est tout. »', defy: 'Lui faire signe', defyText: 'Dans le reflet, la main te répond.' },
      { title: 'La première porte', text: 'Derrière l’Éclipse, une porte. Tu l’ouvres. L’observatoire t’attend, exactement comme au premier jour.', heed: 'Entrer sans réfléchir', heedText: '« Tu vois ? On est chez nous. »', defy: 'Marquer le mur', defyText: 'Tu graves un trait. Il y en a déjà onze.' },
      { title: 'La montre, encore', text: '23 h 46. L’aiguille a reculé d’une minute.', heed: 'La remonter', heedText: '« On peut rester avant. Toujours avant. »', defy: 'La laisser avancer', defyText: 'Le tic-tac te fait mal. Il continue.' },
      { title: 'Le banc du jardin', text: 'Deux tasses. L’une est vide. L’autre fume encore.', heed: 'Boire les deux', heedText: '« Il n’y a jamais eu qu’une tasse. »', defy: 'S’asseoir à côté', defyText: 'Tu attends un moment. Ce n’est pas désagréable.' },
      { title: 'Ta propre voix', text: 'Le Prisme répète une phrase en boucle. C’est toi qui la dis : « J’arrive dans une minute. »', heed: 'Le faire taire', heedText: '« Tu n’as jamais dit ça. »', defy: 'Écouter jusqu’au bout', defyText: 'Après la phrase, il y a un silence. Puis une sonnerie.' },
      { title: 'La deuxième porte', text: 'La poignée est chaude. De l’autre côté, quelqu’un respire au même rythme que toi.', heed: 'Reculer', heedText: '« Pas encore. Tu n’es pas prêt. »', defy: 'Poser la main', defyText: 'De l’autre côté, une main se pose aussi.' },
      { title: 'Sept appels manqués', text: 'L’Heure Zéro s’éteint. Il est 23 h 47, et cette fois la montre ne s’arrête pas.', heed: 'Fermer les yeux', heedText: '« Je peux effacer ça. Laisse-moi faire. »', defy: 'Lire les messages', defyText: '« Ne te presse pas. Conduis doucement. »' },
      { title: 'Le rire', text: 'Sous les cendres de la Rosace, un son que tu avais perdu. Elle rit.', heed: 'L’enterrer', heedText: '« Ça fera moins mal. »', defy: 'Rire aussi', defyText: 'Ça fait mal. Et puis un peu moins.' },
      { title: 'La vitre', text: 'Plus de reflet. Il ne reste que la voix, tout près, et c’est la tienne.', heed: 'Lui obéir', heedText: '« Restons ensemble. Rien que nous. »', defy: 'Lui parler', defyText: '« Tu as été utile. Je ne t’en veux pas. »' },
    ],

    // Après l'Éclipse Absolue
    finale: {
      title: 'La dernière porte', text: 'L’Éclipse se défait. Il y a la porte, et il y a la voix. Elle ne dit plus rien. Elle attend.',
      options: {
        rester: { name: 'Rester', desc: 'Il fait doux, ici. Personne ne part.', icon: 'eclipse_mastery' },
        ouvrir: { name: 'Ouvrir la porte', desc: 'Dehors, quelque chose ressemble à du soleil.', icon: 'solar' },
        reveiller: { name: 'Serrer sa main', desc: 'Il y a une main dans la tienne. Elle est là depuis le début.', icon: 'stellar_aegis' },
        nommer: { name: 'Dire son nom', desc: 'Quatre souvenirs dans ta main. Tu sais maintenant à qui ils étaient.', icon: 'heal' },
      },
    },
    endings: {
      nuit: { title: 'La Longue Nuit', text: 'Tu restes. La voix te raconte la même histoire, et tu fais semblant de ne pas en connaître la fin. Demain, quelqu’un se réveillera dans l’observatoire.' },
      crepuscule: { title: 'Le Crépuscule', text: 'Tu ouvres la porte. Derrière, l’observatoire, exactement comme au premier jour. À trop écouter la voix, tu ne reconnais plus la sortie.' },
      aube: { title: 'L’Aube', text: 'La lumière te brûle les yeux. Il est 23 h 48. Rien n’est réparé, mais le temps passe de nouveau, et tu passes avec lui.' },
      nom: { title: 'Son Nom', text: 'Tu dis son nom à voix haute. La voix se tait, puis elle pleure, et c’est toi qui pleures. Très loin, quelqu’un répond.' },
      matin: { title: 'Le Matin', text: 'Un plafond blanc. Une machine qui compte. Une main serre la tienne, et la voix douce dit : « Tu en as mis, du temps. » Elle n’était jamais partie. C’était toi. Sur la table, une fleur que tu n’as jamais vue.' },
    },

    // Souvenirs cachés : dans ces vagues, trois parades parfaites les font apparaître
    memories: {
      8: 'Souvenir : Un ticket de train pour deux.',
      23: 'Souvenir : Une liste de courses, une écriture ronde.',
      38: 'Souvenir : Une photo floue. Vous riiez trop.',
      52: 'Souvenir : Une clé, et une étiquette : « chez nous ».',
    },
    MEMORY_PARRIES: 3,
    MAX_DOUBT: 11,
    LOST_DOUBT: 7,
  };

  const T = S.STORY;
  T.pick = (list, n) => list[Math.abs(Math.floor(n)) % list.length];
  // Ennemis imaginaires à faire entrer avec un assaut : aucun au premier chapitre, puis selon le doute
  T.phantomCount = (wave, doubt) => (wave < 26 && doubt < 2 ? 0 : Math.min(4, Math.floor(doubt / 2) + (wave >= 26 ? 1 : 0)));
  T.endingFor = (choice, doubt) => (choice === 'rester' ? 'nuit' : (choice === 'nommer' ? 'nom' : (choice === 'reveiller' ? 'matin' : (doubt >= T.LOST_DOUBT ? 'crepuscule' : 'aube'))));

  // Mémoire d'une partie à l'autre
  T.emptyMeta = () => ({ falls: 0, lastWave: 0, heed: 0, defy: 0, memories: [], others: [], calls: 0, endings: [], lastEnding: null });

  // Phrase d'ouverture d'une vague : { text, other } ou null
  T.lineFor = (wave, meta) => {
    const seen = meta.endings.length;
    const other = T.other.find(([w, need]) => w === wave && seen >= need && seen > 0);
    if (other) return { text: other[2], other: true };
    if (wave === 1) return { text: (meta.falls === 0 && T.afterEnding[meta.lastEnding]) || T.pick(T.returns, Math.min(meta.falls, 1) + Math.max(0, meta.falls - 1) % 4) };
    if (S.isBossWave(wave)) return null;
    if (meta.falls > 0 && wave === meta.lastWave) return { text: T.pick(T.fellHere, meta.falls) };
    if (wave === 17 && meta.heed + meta.defy >= 4) {
      if (meta.heed >= meta.defy * 3) return { text: T.trusting };
      if (meta.defy >= meta.heed * 3) return { text: T.defiant };
    }
    return T.lines[wave - 1] ? { text: T.lines[wave - 1] } : null;
  };

  T.titleLine = (meta, run, date) => {
    const h = date.getHours();
    const L = T.titleLines;
    if (h === 23 && date.getMinutes() === 47) return L.hour;
    if (meta.endings.includes('matin')) return L.done;
    if (h < 5) return L.night;
    if (meta.endings.length) return L.ended;
    if (run && meta.falls) return L.fell.replace('{wave}', run.now.wave);
    return '';
  };
})(typeof window !== 'undefined' ? window : globalThis);
