export const oneSwipe = {
    id: "zampata",
    label: "Una zampata",
    title: "Sposta fino a 5 pezzi e se ne va",
    *visit(cat) {
        yield* cat.arrive();
        yield* cat.swipe(5);
        yield* cat.leave();
    },
};
