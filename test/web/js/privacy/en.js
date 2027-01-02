export default {
    title: "Privacy and cookies",
    back: "Back",
    language: "Language",
    updated: "Updated on {date}",
    short: { title: "In short", lines: [
            "Kuedro uses no cookies of its own, no statistics and no profiling. That is why there is no banner to accept.",
            "Only the technical data the game needs stays in your browser, and you can delete it below.",
            "You need no account to play. The photos you import stay on your device: they are not sent.",
            "Kuedro may show ads from its makers, picked at random and without using data about you. On other platforms the ads may be the platform's, under its own privacy notice.",
        ] },
    controller: { title: "Who is responsible for the data", lines: ["The data controller is {controller}. For any question or request: [{contact}](controller)."] },
    browser: {
        title: "What stays in your browser",
        lines: [
            "The game uses the browser's storage (localStorage and sessionStorage), which works in a similar way to cookies. It is all technical storage, needed for what you ask of the game: the law requires no consent for it (art. 122 of the Italian Privacy Code, art. 5(3) of Directive 2002/58/EC).",
        ],
        head: { what: "What", why: "What it is for", until: "Until when" },
        rows: {
            choices: { what: "Your choices", why: "Language, colours, controls, settings, last figure, codes used", until: "Until you delete them" },
            game: { what: "The game in progress", why: "Finding the pieces where they were if you reload the page", until: "Until you close the tab" },
            figures: { what: "The figures you make", why: "Finding figures, drafts and uploaded pictures again", until: "Until you delete them" },
            copies: { what: "Copies of the server's answers", why: "Showing numbers, tags and profiles even if the server does not answer", until: "Until you delete them" },
            reserved: { what: "Login and management profiles", why: "Only on the reserved pages: remembering who is logged in and the profiles they edit", until: "The login ends after 30 days without use or when you log out, the profiles when you delete them" },
        },
    },
    clear: {
        ask: "Delete the saved data",
        warn: "You will lose the settings, the game in progress and the figures saved only in this browser. Continue?",
        yes: "Yes, delete everything", no: "Cancel", done: "Done: Kuedro has no more data in this browser.",
    },
    stats: {
        short: "Kuedro does no profiling. Only if you accept, Google Analytics counts how games go, with its cookies, and the game's server counts the times of each figure.",
        title: "Statistics, only if you accept", lines: [
            "If you accept, Google Analytics receives how games go: figure, pieces already laid, playing time, pieces placed, hints, game finished, left or continued. It also receives data about the browser and device and an approximate location. We send no names, photos or figures you made.",
            "If you accept, the game's server receives the times too: for each game finished without hints, the figure, the pieces missing at the start and the seconds. They are used to work out how hard the figures are. It keeps only counts, with no IP address or anything else about you: so afterwards they can no longer be linked to you.",
            "It uses the cookies _ga and _ga_…, which last 6 months at most. The data about games stay in Google Analytics for 14 months at most. Nothing of Google is loaded before your yes.",
            "The legal basis is your consent (art. 6(1)(a) GDPR). They are processed for us by Google Ireland Limited, which may transfer them to the United States with the safeguards required by the GDPR: [Google's privacy policy](google).",
            "You can change your mind here at any time. If you refuse, the cookies are deleted and the game works the same. We ask you again after 6 months.",
        ],
        yes: "Now: you have accepted.", no: "Now: no statistics.", accept: "Accept", refuse: "Refuse",
    },
    parts: [
        { title: "What reaches the servers", lines: [
                "The pages are hosted by GitHub Pages. GitHub records the IP address of visitors for security reasons, and may process it in the United States with the safeguards required by the GDPR: [GitHub's privacy statement](github).",
                "Figures and solutions come from the game's server. To answer, it receives your IP address and the game's question, for example the position of the pieces. The program does not record who asked.",
            ] },
        { title: "The reserved pages", lines: [
                "The management pages ask you to log in with Google or Facebook. Their services are loaded only when you choose them, and from then on they may use cookies of their own: [Google's privacy policy](google), [Meta's privacy policy](meta).",
                "From them the server receives your name and email address, only to check whether you may enter. If you may, a code with these data stays in your browser. The list of allowed addresses is on the server for as long as access is authorised.",
                "Figures saved on the server, with their pictures and the name written as author, are visible to everyone and stay until they are removed.",
            ] },
        { title: "Why we may use these data", lines: [
                "The legal basis is the legitimate interest in running the game and protecting the site and the reserved pages (art. 6(1)(f) GDPR). We do not sell data and make no automated decisions about you.",
                "You are not obliged to give these data, but without the IP address the pages cannot reach your browser.",
            ] },
        { title: "Your rights", lines: [
                "You can ask to see, correct, delete or receive your data, to restrict their use, and object to their use (articles 15-22 GDPR). Write to the contact above.",
                "You can also complain to the [Italian data protection authority](garante) or to the [authority of your country](authorities).",
            ] },
        { title: "Other sites", lines: ["Kuedro's 3D views can appear inside other sites: for everything else on those pages, their own privacy notice applies."] },
    ],
};
