// The block «Kuedro 3D» in the editor: paste the code of «Incorpora» or choose a saved view; the preview is the page's
// own iframe (render.php). Plain JavaScript on WordPress's own libraries: nothing to compile.
(({ blocks, blockEditor, components, element, serverSideRender }) => {
  const { createElement: el, Fragment, useState } = element;
  const { useBlockProps, InspectorControls, BlockControls } = blockEditor;
  const { Button, Disabled, PanelBody, Placeholder, SelectControl, TextControl, TextareaControl, ToolbarButton, ToolbarGroup } = components;
  const { views, viewer } = window.kuedroViewerBlock ?? { views: [], viewer: "" };

  /** An iframe becomes its link and size: WordPress takes iframes away from what authors without full rights save. */
  function fromPasted(text) {
    const frame = new DOMParser().parseFromString(text, "text/html").querySelector("iframe[src]");
    if (!frame) return { code: text.trim() };
    const link = new URL(frame.getAttribute("src"), viewer);
    if (!link.searchParams.has("ui")) link.searchParams.set("ui", "1"); // an iframe without ui=0 has the panels
    return { code: link.href, width: frame.getAttribute("width") ?? "", height: frame.getAttribute("height") ?? "" };
  }

  /** The choice of the view: a saved one or a pasted code. */
  function Chooser({ attributes, onChoose }) {
    const [text, setText] = useState(attributes.code);
    return el(Placeholder, { icon: "screenoptions", label: "Kuedro 3D", isColumnLayout: true,
      instructions: "Prepara la vista nel viewer, premi «Incorpora» e incolla qui lo script, l'iframe o il link." },
      views.length > 0 && el(SelectControl, { label: "Vista salvata", value: attributes.view, __nextHasNoMarginBottom: true,
        options: [{ value: 0, label: "Scegli…" }, ...views], onChange: (id) => Number(id) && onChoose({ view: Number(id) }) }),
      el(TextareaControl, { label: "Codice del viewer", value: text, rows: 4, onChange: setText, __nextHasNoMarginBottom: true }),
      el("div", null,
        el(Button, { variant: "primary", disabled: !text.trim(), onClick: () => onChoose(fromPasted(text)) }, "Mostra"),
        " ", el(Button, { variant: "link", href: viewer, target: "_blank" }, "Apri il viewer")));
  }

  function Edit({ attributes, setAttributes }) {
    const [changing, setChanging] = useState(false);
    const empty = !attributes.code && !attributes.view;
    const size = (name, label) => el(TextControl, { label, value: attributes[name], placeholder: "come nel codice",
      onChange: (v) => setAttributes({ [name]: v.trim() }), __nextHasNoMarginBottom: true, __next40pxDefaultSize: true });
    return el(Fragment, null,
      el(InspectorControls, null, el(PanelBody, { title: "Misura" }, size("width", "Larghezza (640, 100%)"), size("height", "Altezza (480, 60vh)"))),
      !empty && el(BlockControls, null, el(ToolbarGroup, null, el(ToolbarButton, { onClick: () => setChanging(!changing) }, changing ? "Annulla" : "Cambia vista"))),
      el("div", useBlockProps(), empty || changing
        ? el(Chooser, { attributes, onChoose: (chosen) => { setAttributes({ view: 0, code: "", width: "", height: "", ...chosen }); setChanging(false); } })
        // Disabled: a click on the 3D view selects the block
        : el(Disabled, null, el(serverSideRender, { block: "kuedro/viewer", attributes, httpMethod: "POST", skipBlockSupportAttributes: true }))));
  }

  blocks.registerBlockType("kuedro/viewer", { edit: Edit, save: () => null });
})(window.wp);
