<?php
/**
 * The saved views, menu «Kuedro 3D»: each has a name and the code pasted from the viewer. A page shows one with
 * [kuedro vista="ID"] or with the block: changing the code here changes it in every page.
 */

namespace Kuedro\Viewer;

defined( 'ABSPATH' ) || exit;

const VIEW_TYPE = 'kuedro_view';
const CODE_META = '_kuedro_code';

/** The code of a saved view, "" if there is none that can be shown. */
function saved_code( $id ) {
	$post = get_post( (int) $id );
	if ( ! $post || VIEW_TYPE !== $post->post_type ) {
		return '';
	}
	if ( 'publish' !== $post->post_status && ! current_user_can( 'edit_post', $post->ID ) ) {
		return '';
	}
	return (string) get_post_meta( $post->ID, CODE_META, true );
}

add_action(
	'init',
	static function () {
		register_post_type(
			VIEW_TYPE,
			array(
				'labels'               => array(
					'name'               => 'Viste Kuedro 3D',
					'singular_name'      => 'Vista Kuedro 3D',
					'menu_name'          => 'Kuedro 3D',
					'all_items'          => 'Tutte le viste',
					'add_new'            => 'Aggiungi vista',
					'add_new_item'       => 'Aggiungi una vista',
					'edit_item'          => 'Modifica la vista',
					'search_items'       => 'Cerca tra le viste',
					'not_found'          => 'Nessuna vista salvata.',
					'not_found_in_trash' => 'Nessuna vista nel cestino.',
				),
				'public'               => false,
				'show_ui'              => true,
				'menu_icon'            => 'dashicons-screenoptions',
				'supports'             => array( 'title' ),
				'register_meta_box_cb' => __NAMESPACE__ . '\\add_code_box',
			)
		);
	}
);

function add_code_box() {
	add_meta_box( 'kuedro-code', 'Codice del viewer', __NAMESPACE__ . '\\show_code_box', VIEW_TYPE, 'normal', 'high' );
}

function show_code_box( $post ) {
	$code = (string) get_post_meta( $post->ID, CODE_META, true );
	wp_nonce_field( 'kuedro_code', 'kuedro_nonce' );
	?>
	<p><label for="kuedro-code-text">
		Apri il <a href="<?php echo esc_url( site() . 'viewer/' ); ?>" target="_blank" rel="noopener">viewer</a>, prepara la vista,
		premi «Incorpora» e incolla qui lo script, l'iframe o il link.
	</label></p>
	<textarea id="kuedro-code-text" name="kuedro_code" rows="5" class="large-text code"><?php echo esc_textarea( $code ); ?></textarea>
	<?php
	if ( '' === $code ) {
		return;
	}
	echo '<p>Da mettere nella pagina: <code>' . esc_html( shortcode_of( $post->ID ) ) . '</code></p>';
	echo view_html( $code ); // phpcs:ignore WordPress.Security.EscapeOutput -- built and escaped by View.
}

/** The shortcode that shows a saved view. */
function shortcode_of( $id ) {
	return sprintf( '[kuedro vista="%d"]', $id );
}

add_action(
	'save_post_' . VIEW_TYPE,
	static function ( $id ) {
		$nonce = isset( $_POST['kuedro_nonce'] ) ? sanitize_key( $_POST['kuedro_nonce'] ) : '';
		if ( ! isset( $_POST['kuedro_code'] ) || ! wp_verify_nonce( $nonce, 'kuedro_code' ) || ! current_user_can( 'edit_post', $id ) ) {
			return;
		}
		// kept as pasted: it is never printed as HTML, View only reads the options from it
		update_post_meta( $id, CODE_META, wp_slash( trim( wp_check_invalid_utf8( wp_unslash( $_POST['kuedro_code'] ) ) ) ) ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
	}
);

// the shortcode of each view in the list
add_filter(
	'manage_' . VIEW_TYPE . '_posts_columns',
	static function ( $columns ) {
		return array_slice( $columns, 0, 2, true ) + array( 'kuedro_shortcode' => 'Shortcode' ) + $columns;
	}
);
add_action(
	'manage_' . VIEW_TYPE . '_posts_custom_column',
	static function ( $column, $id ) {
		if ( 'kuedro_shortcode' === $column ) {
			echo '<code>' . esc_html( shortcode_of( $id ) ) . '</code>';
		}
	},
	10,
	2
);
