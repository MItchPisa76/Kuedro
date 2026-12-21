// Small DOM helpers shared by the pages.

/**
 * The element with this id. The pages always hold the ids their scripts use, so it is typed as present;
 * give the element's type when more than HTMLElement is needed: $<HTMLInputElement>("setSens").value.
 */
export const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
