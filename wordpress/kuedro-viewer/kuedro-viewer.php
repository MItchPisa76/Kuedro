<?php
/**
 * Plugin Name:       Kuedro 3D
 * Description:       Mette nelle pagine le viste 3D di Kuedro: si incolla il codice (o il link) dato da «Incorpora» nel viewer.
 * Version:           1.0.0
 * Requires at least: 6.3
 * Requires PHP:      7.4
 * Author:            MItch
 * Text Domain:       kuedro-viewer
 */

namespace Kuedro\Viewer;

defined( 'ABSPATH' ) || exit;

require __DIR__ . '/includes/class-view.php'; // the code of «Incorpora» -> an iframe (no WordPress inside)
require __DIR__ . '/includes/library.php';    // the saved views: menu «Kuedro 3D»
require __DIR__ . '/includes/render.php';     // the shortcode, the block, a link alone on its line
