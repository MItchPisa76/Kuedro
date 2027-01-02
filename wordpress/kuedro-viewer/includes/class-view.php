<?php
/**
 * A 3D view of the Kuedro site: which page (a solution or the pieces), its options, its size.
 * Reads what «Incorpora» gives (script, iframe or link) and writes the iframe, as Kuedro_private/web-src/src/embed.ts does.
 * The pasted HTML is never printed: only the page's options are taken from it, and the address is always
 * the one of the Kuedro site. No WordPress functions here: tested alone in wordpress/tests/view-test.php.
 */

namespace Kuedro\Viewer;

final class View {
	/** Where the site is published. */
	const SITE = 'https://mitchpisa76.github.io/Kuedro/';

	/** The pages of the site, by the name they have in data-kuedro. */
	const PAGES = array(
		'viewer' => 'viewer/',
		'pezzi'  => 'web/pezzi.html',
	);

	/** Every address these pages have or had (/viewerTS and /webTS: without WebGL; the site goes there by itself). */
	const ADDRESSES = array(
		'viewer' => '~^(?:viewer(?:TS)?/(?:index\.html)?|viewer(?:TS)?|(?:web|webTS|web_test)/viewer\.html)$~',
		'pezzi'  => '~^(?:web|webTS|web_test)/pezzi\.html$~',
	);

	/** @var string A key of PAGES. */
	private $page;
	/** @var array<string,string> The options of the page's address. */
	private $options = array();
	/** @var string CSS sizes. */
	private $width  = '100%';
	private $height = '480px';

	/**
	 * @param string               $page    A key of PAGES; anything else is the viewer.
	 * @param array<string,string> $options Options of the page (README of Kuedro_private/web-src), plus width and height.
	 */
	public function __construct( $page, array $options ) {
		$this->page = isset( self::PAGES[ $page ] ) ? $page : ( 'pieces' === $page ? 'pezzi' : 'viewer' );
		$this->set( $options );
	}

	/**
	 * The view of a pasted code: the script (<div data-kuedro=…>), the iframe or the link.
	 *
	 * @param string $code What was pasted.
	 * @param string $site Where the site is published.
	 * @return View|null Null if it is not a code of the viewer.
	 */
	public static function from_code( $code, $site = self::SITE ) {
		$code = trim( (string) $code );
		foreach ( self::tags( $code ) as $tag ) {
			if ( isset( $tag['data-kuedro'] ) ) {
				$options = array();
				foreach ( $tag as $name => $value ) {
					if ( 0 === strpos( $name, 'data-' ) && 'data-kuedro' !== $name ) {
						$options[ substr( $name, 5 ) ] = $value;
					}
				}
				return new self( $tag['data-kuedro'], $options );
			}
			if ( isset( $tag['src'] ) ) {
				$view = self::from_link( $tag['src'], $site );
				if ( $view ) {
					// an iframe says by itself if it has the panels: no ui=0 means that it does
					$view->options += array( 'ui' => '1' );
					$view->set( array_intersect_key( $tag, array( 'width' => 1, 'height' => 1 ) ) );
					return $view;
				}
			}
		}
		return self::from_link( self::decode( $code ), $site );
	}

	/** The view of an address of the site, or null. */
	private static function from_link( $link, $site ) {
		$bare = static function ( $url ) {
			return preg_replace( '~^https?://~i', '', $url );
		};
		list( $address, $query ) = explode( '?', explode( '#', $link )[0], 2 ) + array( '', '' );
		$address = $bare( $address );
		$site    = $bare( $site );
		if ( 0 !== strpos( $address, $site ) ) {
			return null;
		}
		foreach ( self::ADDRESSES as $page => $pattern ) {
			if ( preg_match( $pattern, substr( $address, strlen( $site ) ) ) ) {
				parse_str( $query, $options );
				return new self( $page, $options );
			}
		}
		return null;
	}

	/**
	 * Changes some options (and the size); an empty value leaves what there was.
	 *
	 * @param array<string,mixed> $options As in the constructor.
	 */
	public function set( array $options ) {
		foreach ( $options as $name => $value ) {
			$value = is_scalar( $value ) ? trim( (string) $value ) : '';
			if ( '' === $value ) {
				continue;
			}
			if ( 'width' === $name || 'height' === $name ) {
				$this->$name = self::size( $value ) ?? $this->$name;
			} elseif ( preg_match( '/^[a-z][a-z0-9-]*$/', (string) $name ) ) {
				$this->options[ $name ] = $value;
			}
		}
	}

	/** A size as CSS: a number is in pixels. Null if it is not a size. */
	private static function size( $value ) {
		if ( preg_match( '/^\d+$/', $value ) ) {
			return $value . 'px';
		}
		return preg_match( '/^\d+(?:\.\d+)?(?:px|%|em|rem|vw|vh|svh|dvh)$/', $value ) ? $value : null;
	}

	/** The address of the page with its options; without ui, only the 3D view. */
	public function url( $site = self::SITE ) {
		return $site . self::PAGES[ $this->page ] . '?' . http_build_query( $this->options + array( 'ui' => '0' ), '', '&', PHP_QUERY_RFC3986 );
	}

	/** The iframe, ready to be printed. */
	public function html( $site = self::SITE ) {
		return sprintf(
			'<iframe class="kuedro-view" src="%s" title="Kuedro 3D" loading="lazy" allowfullscreen style="border:0;display:block;width:%s;height:%s;max-width:100%%"></iframe>',
			htmlspecialchars( $this->url( $site ), ENT_QUOTES, 'UTF-8' ),
			$this->width,
			$this->height
		);
	}

	/**
	 * The attributes of each tag of an HTML text.
	 *
	 * @return array<int,array<string,string>>
	 */
	private static function tags( $html ) {
		// a value in quotes may hold a ">"
		preg_match_all( '~<[a-z][a-z0-9]*((?:[^>"\']|"[^"]*"|\'[^\']*\')*)>~i', $html, $found );
		$tags = array();
		foreach ( $found[1] as $text ) {
			$tag = array();
			preg_match_all( '~([a-z][a-z0-9-]*)\s*=\s*(?:"([^"]*)"|\'([^\']*)\')~i', $text, $attributes, PREG_SET_ORDER );
			foreach ( $attributes as $a ) {
				$tag[ strtolower( $a[1] ) ] = self::decode( isset( $a[3] ) ? $a[3] : $a[2] );
			}
			$tags[] = $tag;
		}
		return $tags;
	}

	private static function decode( $text ) {
		return html_entity_decode( $text, ENT_QUOTES | ENT_HTML5, 'UTF-8' );
	}
}
