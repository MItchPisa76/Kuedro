export default {
    title: "Privacidad y cookies",
    back: "Atrás",
    language: "Idioma",
    updated: "Actualizada el {date}",
    short: { title: "En resumen", lines: [
            "Kuedro no usa cookies propias, estadísticas ni perfiles. Por eso no hay un banner que aceptar.",
            "En tu navegador solo quedan los datos técnicos que necesita el juego, y puedes borrarlos aquí abajo.",
            "Para jugar no hace falta una cuenta. Las fotos que importas se quedan en tu dispositivo: no se envían.",
            "Kuedro puede mostrar anuncios de sus creadores, elegidos al azar y sin usar datos sobre ti. En otras plataformas los anuncios pueden ser de la plataforma, con su propio aviso de privacidad.",
        ] },
    controller: { title: "Quién responde de los datos", lines: ["El responsable del tratamiento es {controller}. Para cualquier pregunta o solicitud: [{contact}](controller)."] },
    browser: {
        title: "Qué queda en tu navegador",
        lines: [
            "El juego usa la memoria del navegador (localStorage y sessionStorage), que funciona de forma parecida a las cookies. Todo es técnico y necesario para lo que pides al juego: la ley no exige consentimiento (art. 122 del Código de privacidad italiano, art. 5.3 de la Directiva 2002/58/CE).",
        ],
        head: { what: "Qué", why: "Para qué sirve", until: "Hasta cuándo" },
        rows: {
            choices: { what: "Tus elecciones", why: "Idioma, colores, controles, ajustes, última figura, códigos usados", until: "Hasta que las borres" },
            game: { what: "La partida en curso", why: "Encontrar las piezas donde estaban si recargas la página", until: "Hasta que cierres la pestaña" },
            figures: { what: "Las figuras que creas", why: "Recuperar figuras, borradores e imágenes subidas", until: "Hasta que las borres" },
            copies: { what: "Copias de respuestas del servidor", why: "Mostrar números, etiquetas y perfiles aunque el servidor no responda", until: "Hasta que las borres" },
            reserved: { what: "Acceso y perfiles de gestión", why: "Solo en las páginas reservadas: recordar quién ha entrado y los perfiles que modifica", until: "El acceso caduca tras 30 días sin uso o al salir, los perfiles cuando los borres" },
        },
    },
    clear: {
        ask: "Borrar los datos guardados",
        warn: "Perderás los ajustes, la partida en curso y las figuras guardadas solo en este navegador. ¿Continuar?",
        yes: "Sí, borrar todo", no: "Cancelar", done: "Hecho: Kuedro ya no tiene datos en este navegador.",
    },
    stats: {
        short: "Kuedro no hace perfiles. Solo si aceptas, Google Analytics cuenta cómo van las partidas, con sus cookies, y el servidor del juego cuenta los tiempos de cada figura.",
        title: "Las estadísticas, solo si aceptas", lines: [
            "Si aceptas, Google Analytics recibe cómo van las partidas: figura, piezas ya puestas, tiempo de juego, piezas colocadas, ayudas, partida terminada, abandonada o continuada. También recibe datos del navegador y del dispositivo y una ubicación aproximada. No enviamos nombres, fotos ni figuras creadas por ti.",
            "Si aceptas, el servidor del juego también recibe los tiempos: de cada partida terminada sin ayudas, la figura, las piezas que faltaban al principio y los segundos. Sirven para calcular la dificultad de las figuras. Solo guarda recuentos, sin dirección IP ni nada más sobre ti: por eso después ya no se pueden vincular contigo.",
            "Usa las cookies _ga y _ga_…, que duran como máximo 6 meses. Los datos de las partidas permanecen en Google Analytics como máximo 14 meses. Antes de tu sí no se carga nada de Google.",
            "La base jurídica es tu consentimiento (art. 6.1.a del RGPD). Los trata por nosotros Google Ireland Limited, que puede transferirlos a Estados Unidos con las garantías previstas por el RGPD: [política de privacidad de Google](google).",
            "Puedes cambiar de idea aquí cuando quieras. Si rechazas, las cookies se borran y el juego funciona igual. Te lo preguntamos de nuevo a los 6 meses.",
        ],
        yes: "Ahora: has aceptado.", no: "Ahora: sin estadísticas.", accept: "Aceptar", refuse: "Rechazar",
    },
    parts: [
        { title: "Qué llega a los servidores", lines: [
                "Las páginas están alojadas en GitHub Pages. GitHub registra la dirección IP de los visitantes por motivos de seguridad y puede tratarla en Estados Unidos con las garantías previstas por el RGPD: [declaración de privacidad de GitHub](github).",
                "Las figuras y las soluciones llegan del servidor del juego. Para responder recibe tu dirección IP y la pregunta del juego, por ejemplo la posición de las piezas. El programa no registra quién la hizo.",
            ] },
        { title: "Las páginas reservadas", lines: [
                "Las páginas de gestión piden entrar con Google o Facebook. Sus servicios se cargan solo cuando los eliges, y desde ese momento pueden usar cookies propias: [política de privacidad de Google](google), [política de privacidad de Meta](meta).",
                "De ellos el servidor recibe tu nombre y tu correo electrónico, solo para comprobar si puedes entrar. Si puedes, un código con estos datos queda en tu navegador. La lista de direcciones admitidas está en el servidor mientras el acceso esté autorizado.",
                "Las figuras guardadas en el servidor, con sus imágenes y el nombre escrito como autor, son visibles para todos y permanecen hasta que se eliminan.",
            ] },
        { title: "Por qué podemos usar estos datos", lines: [
                "La base jurídica es el interés legítimo en hacer funcionar el juego y proteger el sitio y las páginas reservadas (art. 6.1.f del RGPD). No vendemos datos ni tomamos decisiones automatizadas sobre ti.",
                "No estás obligado a dar estos datos, pero sin la dirección IP las páginas no pueden llegar a tu navegador.",
            ] },
        { title: "Tus derechos", lines: [
                "Puedes pedir ver, corregir, borrar o recibir tus datos, limitar su uso y oponerte a él (artículos 15 a 22 del RGPD). Escribe al contacto indicado arriba.",
                "También puedes reclamar ante la [autoridad italiana de protección de datos](garante) o la [autoridad de tu país](authorities).",
            ] },
        { title: "Otros sitios", lines: ["Las vistas 3D de Kuedro pueden aparecer dentro de otros sitios: para todo lo demás de esas páginas vale su propia política de privacidad."] },
    ],
};
