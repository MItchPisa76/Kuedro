export default {
    title: "Confidentialité et cookies",
    back: "Retour",
    language: "Langue",
    updated: "Mise à jour le {date}",
    short: { title: "En bref", lines: [
            "Kuedro n'utilise ni cookies propres, ni statistiques, ni profilage. C'est pourquoi il n'y a pas de bandeau à accepter.",
            "Seules les données techniques nécessaires au jeu restent dans votre navigateur, et vous pouvez les effacer ci-dessous.",
            "Aucun compte n'est nécessaire pour jouer. Les photos que vous importez restent sur votre appareil : elles ne sont pas envoyées.",
            "Kuedro peut afficher des annonces de ses créateurs, choisies au hasard et sans utiliser de données sur vous. Sur d'autres plateformes, les annonces peuvent être celles de la plateforme, selon sa propre politique de confidentialité.",
        ] },
    controller: { title: "Qui est responsable des données", lines: ["Le responsable du traitement est {controller}. Pour toute question ou demande : [{contact}](controller)."] },
    browser: {
        title: "Ce qui reste dans votre navigateur",
        lines: [
            "Le jeu utilise la mémoire du navigateur (localStorage et sessionStorage), qui fonctionne un peu comme les cookies. Ce sont uniquement des outils techniques, nécessaires à ce que vous demandez au jeu : la loi n'exige pas de consentement (art. 122 du Code italien de la vie privée, art. 5.3 de la directive 2002/58/CE).",
        ],
        head: { what: "Quoi", why: "À quoi ça sert", until: "Jusqu'à quand" },
        rows: {
            choices: { what: "Vos choix", why: "Langue, couleurs, commandes, réglages, dernière figure, codes utilisés", until: "Jusqu'à ce que vous les effaciez" },
            game: { what: "La partie en cours", why: "Retrouver les pièces à leur place si vous rechargez la page", until: "Jusqu'à la fermeture de l'onglet" },
            figures: { what: "Les figures que vous créez", why: "Retrouver les figures, brouillons et images chargées", until: "Jusqu'à ce que vous les effaciez" },
            copies: { what: "Copies des réponses du serveur", why: "Afficher nombres, tags et profils même si le serveur ne répond pas", until: "Jusqu'à ce que vous les effaciez" },
            reserved: { what: "Connexion et profils de gestion", why: "Seulement dans les pages réservées : se souvenir de la personne connectée et des profils qu'elle modifie", until: "La connexion expire après 30 jours sans utilisation ou à la déconnexion, les profils quand vous les effacez" },
        },
    },
    clear: {
        ask: "Effacer les données enregistrées",
        warn: "Vous perdrez les réglages, la partie en cours et les figures enregistrées seulement dans ce navigateur. Continuer ?",
        yes: "Oui, tout effacer", no: "Annuler", done: "C'est fait : Kuedro n'a plus de données dans ce navigateur.",
    },
    stats: {
        short: "Kuedro ne fait pas de profilage. Seulement si vous acceptez, Google Analytics compte comment se passent les parties, avec ses cookies, et le serveur du jeu compte les temps de chaque figure.",
        title: "Les statistiques, seulement si vous acceptez", lines: [
            "Si vous acceptez, Google Analytics reçoit le déroulement des parties : figure, pièces déjà posées, temps de jeu, pièces placées, aides, partie terminée, quittée ou poursuivie. Il reçoit aussi des données sur le navigateur et l'appareil et une position approximative. Nous n'envoyons ni noms, ni photos, ni figures que vous avez créées.",
            "Si vous acceptez, le serveur du jeu reçoit aussi les temps : pour chaque partie terminée sans aide, la figure, les pièces qui manquaient au début et les secondes. Ils servent à calculer la difficulté des figures. Il ne conserve que des totaux, sans adresse IP ni rien d'autre sur vous : ensuite, on ne peut donc plus les relier à vous.",
            "Il utilise les cookies _ga et _ga_…, qui durent au maximum 6 mois. Les données des parties restent dans Google Analytics au maximum 14 mois. Rien de Google n'est chargé avant votre accord.",
            "La base juridique est votre consentement (art. 6.1.a du RGPD). Elles sont traitées pour nous par Google Ireland Limited, qui peut les transférer aux États-Unis avec les garanties prévues par le RGPD : [règles de confidentialité de Google](google).",
            "Vous pouvez changer d'avis ici à tout moment. Si vous refusez, les cookies sont effacés et le jeu fonctionne de la même façon. Nous vous le demandons à nouveau après 6 mois.",
        ],
        yes: "Actuellement : vous avez accepté.", no: "Actuellement : pas de statistiques.", accept: "Accepter", refuse: "Refuser",
    },
    parts: [
        { title: "Ce qui arrive aux serveurs", lines: [
                "Les pages sont hébergées par GitHub Pages. GitHub enregistre l'adresse IP des visiteurs pour des raisons de sécurité et peut la traiter aux États-Unis avec les garanties prévues par le RGPD : [déclaration de confidentialité de GitHub](github).",
                "Les figures et les solutions viennent du serveur du jeu. Pour répondre, il reçoit votre adresse IP et la question du jeu, par exemple la position des pièces. Le programme n'enregistre pas qui l'a posée.",
            ] },
        { title: "Les pages réservées", lines: [
                "Les pages de gestion demandent de se connecter avec Google ou Facebook. Leurs services ne se chargent que lorsque vous les choisissez, et peuvent dès lors utiliser leurs propres cookies : [règles de confidentialité de Google](google), [politique de confidentialité de Meta](meta).",
                "Le serveur reçoit d'eux votre nom et votre adresse e-mail, uniquement pour vérifier si vous pouvez entrer. Si oui, un code contenant ces données reste dans votre navigateur. La liste des adresses admises est sur le serveur, tant que l'accès est autorisé.",
                "Les figures enregistrées sur le serveur, avec leurs images et le nom indiqué comme auteur, sont visibles par tous et restent jusqu'à leur suppression.",
            ] },
        { title: "Pourquoi nous pouvons utiliser ces données", lines: [
                "La base juridique est l'intérêt légitime à faire fonctionner le jeu et à protéger le site et les pages réservées (art. 6.1.f du RGPD). Nous ne vendons pas de données et ne prenons aucune décision automatisée à votre sujet.",
                "Vous n'êtes pas obligé de fournir ces données, mais sans l'adresse IP les pages ne peuvent pas arriver à votre navigateur.",
            ] },
        { title: "Vos droits", lines: [
                "Vous pouvez demander à voir, corriger, effacer ou recevoir vos données, à en limiter l'utilisation et vous y opposer (articles 15 à 22 du RGPD). Écrivez au contact indiqué plus haut.",
                "Vous pouvez aussi introduire une réclamation auprès de l'[autorité italienne de protection des données](garante) ou de l'[autorité de votre pays](authorities).",
            ] },
        { title: "Autres sites", lines: ["Les vues 3D de Kuedro peuvent apparaître dans d'autres sites : pour tout le reste de ces pages, c'est leur propre politique qui s'applique."] },
    ],
};
