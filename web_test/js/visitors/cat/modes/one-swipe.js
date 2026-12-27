export const oneSwipe = {
    id: "zampata",
    label: "Una zampata",
    title: "Sposta fino a 5 pezzi in un colpo",
    *visit(cat) {
        yield* cat.arrive();
        yield* cat.swipe(5);
    },
};
