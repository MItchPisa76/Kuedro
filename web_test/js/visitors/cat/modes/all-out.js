export const allOut = {
    id: "tutto",
    label: "Scombussola tutto",
    title: "Butta fuori tutti i pezzi, poi ci gioca finché non rientrano",
    *visit(cat) {
        yield* cat.arrive();
        yield* cat.swipe(Infinity);
        yield* cat.play();
        yield* cat.leave();
    },
};
