<?php
/**
 * The ways to put a view in a page: the shortcode [kuedro], the block «Kuedro 3D», a link of the viewer alone on
 * its line. They all end in view_html().
 */

namespace Kuedro\Viewer;

defined( 'ABSPATH' ) || exit;

/** Where the Kuedro site is; another copy of it: add_filter( 'kuedro_viewer_site', … ). */
function site() {
	return trailingslashit( apply_filters( 'kuedro_viewer_site', View::SITE ) );
}

/**
 * The iframe of a pasted code.
 *
 * @param string              $code    Script, iframe or link.
 * @param array<string,mixed> $changes Options that win over those of the code (width, height, id…).
 */
function view_html( $code, array $changes = array() ) {
	$view = View::from_code( $code, site() );
	if ( ! $view ) {
		return problem( 'Questo non è un codice del viewer Kuedro: copialo da «Incorpora» (script, iframe o link).' );
	}
	$view->set( $changes );
	return $view->html( site() );
}

/** What is wrong, only for who writes the pages: the visitors see nothing. */
function problem( $text ) {
	return current_user_can( 'edit_posts' ) ? '<p class="kuedro-problem"><strong>Kuedro 3D:</strong> ' . esc_html( $text ) . '</p>' : '';
}

/** A saved view, or what is wrong. */
function saved_html( $id, array $changes = array() ) {
	$code = saved_code( $id );
	return '' === $code ? problem( sprintf( 'la vista %d non c\'è, non è pubblicata o è senza codice.', $id ) ) : view_html( $code, $changes );
}

/**
 * [kuedro vista="12"], [kuedro link="https://…"] or the options one by one: [kuedro goal="Cube4x4x4" id="123"],
 * [kuedro piece="X"]. The other options (width, height, spin…) win over those of the view or of the link.
 */
add_shortcode(
	'kuedro',
	static function ( $atts ) {
		$atts    = (array) $atts;
		$options = array_diff_key( $atts, array( 'vista' => 1, 'link' => 1 ) );
		if ( ! empty( $atts['vista'] ) ) {
			return saved_html( (int) $atts['vista'], $options );
		}
		if ( ! empty( $atts['link'] ) ) {
			return view_html( $atts['link'], $options );
		}
		return ( new View( isset( $options['piece'] ) ? 'pezzi' : 'viewer', $options ) )->html( site() );
	}
);

// a link of the viewer alone on its line, as those of YouTube
add_action(
	'init',
	static function () {
		$address = preg_quote( preg_replace( '~^https?://~i', '', site() ), '~' );
		wp_embed_register_handler(
			'kuedro',
			'~^https?://' . $address . '(?:viewer(?:TS)?/?|web(?:TS)?/(?:viewer|pezzi)\.html)(?:\?.*)?$~',
			static function ( $matches ) {
				return view_html( $matches[0] );
			}
		);
	}
);

add_action(
	'init',
	static function () {
		register_block_type(
			dirname( __DIR__ ) . '/block',
			array(
				'render_callback' => static function ( $attributes ) {
					$size = array_intersect_key( $attributes, array( 'width' => 1, 'height' => 1 ) );
					$html = $attributes['view'] ? saved_html( $attributes['view'], $size ) : ( '' === $attributes['code'] ? '' : view_html( $attributes['code'], $size ) );
					return '' === $html ? '' : '<div ' . get_block_wrapper_attributes() . '>' . $html . '</div>';
				},
			)
		);
	}
);

// what the block needs to know in the editor: the saved views and where the viewer is
add_action(
	'enqueue_block_editor_assets',
	static function () {
		$views = array_map(
			static function ( $post ) {
				return array(
					'value' => $post->ID,
					'label' => '' === $post->post_title ? '#' . $post->ID : $post->post_title,
				);
			},
			get_posts( array( 'post_type' => VIEW_TYPE, 'numberposts' => -1, 'orderby' => 'title', 'order' => 'ASC' ) )
		);
		$data  = array( 'views' => $views, 'viewer' => site() . 'viewer/' );
		wp_add_inline_script( generate_block_asset_handle( 'kuedro/viewer', 'editorScript' ), 'window.kuedroViewerBlock = ' . wp_json_encode( $data, JSON_HEX_TAG ) . ';', 'before' );
	}
);
