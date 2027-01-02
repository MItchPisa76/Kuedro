// Small DOM helpers shared by the pages.
/**
 * The element with this id. The pages always hold the ids their scripts use, so it is typed as present;
 * give the element's type when more than HTMLElement is needed: $<HTMLInputElement>("setSens").value.
 */
export const $ = (id) => document.getElementById(id);
/** The first element under root that matches the selector: the page's own markup, so it is there. */
export const find = (root, selector) => root.querySelector(selector);
/** The element children of el, as HTML elements (the rows of buttons in the page). */
export const kids = (el) => [...el.children];
