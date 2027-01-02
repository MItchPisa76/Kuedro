<?php
/** Tests of the plugin's View, without WordPress: php wordpress/tests/view-test.php */

require __DIR__ . '/../kuedro-viewer/includes/class-view.php';

use Kuedro\Viewer\View;

$failed = 0;
function check( $ok, $what ) {
	global $failed;
	echo ( $ok ? 'ok   ' : 'FAIL ' ) . $what . "\n";
	$failed += $ok ? 0 : 1;
}
/** The address and the size of a code, as "address | width | height". */
function shown( $code ) {
	$view = View::from_code( $code );
	if ( ! $view ) {
		return null;
	}
	preg_match( '~src="([^"]*)".*width:([^;]*);height:([^;]*);~', $view->html(), $m );
	return html_entity_decode( $m[1] ) . " | $m[2] | $m[3]";
}
$site = View::SITE;

// the three codes of «Incorpora» (Kuedro_private/web-src/src/view3d.ts, embedPanel)
$script = '<div data-kuedro="viewer" data-goal="Cube4x4x4" data-id="123" data-hide="X,T" data-ui="0" data-width="640" data-height="480"></div>' . "\n" . '<script src="' . $site . 'web/js/embed.js" defer></script>';
$same   = "{$site}viewer/?goal=Cube4x4x4&id=123&hide=X%2CT&ui=0 | 640px | 480px";
check( shown( $script ) === $same, 'script' );
check( shown( '<iframe src="' . $site . 'viewer/?goal=Cube4x4x4&amp;id=123&amp;hide=X%2CT&amp;ui=0" width="640" height="480" style="border:0"></iframe>' ) === $same, 'iframe' );
check( shown( "{$site}viewer/?goal=Cube4x4x4&id=123&hide=X%2CT" ) === "{$site}viewer/?goal=Cube4x4x4&id=123&hide=X%2CT&ui=0 | 100% | 480px", 'link: only the 3D view' );
check( false !== strpos( shown( "<iframe src=\"{$site}viewer/?goal=A\"></iframe>" ), 'ui=1' ), 'iframe without ui=0: keeps its panels' );

// other addresses and pages
check( shown( "{$site}web/viewer.html?id=2" ) === "{$site}viewer/?id=2&ui=0 | 100% | 480px", 'the old address of the viewer' );
check( shown( "{$site}web/pezzi.html?piece=O" ) === "{$site}web/pezzi.html?piece=O&ui=0 | 100% | 480px", 'pieces, link' );
check( shown( '<div data-kuedro="pezzi" data-piece="jolly-L3D1"></div>' ) === "{$site}web/pezzi.html?piece=jolly-L3D1&ui=0 | 100% | 480px", 'pieces, script' );
check( shown( "{$site}viewer/?goal=A&amp;id=2" ) === "{$site}viewer/?goal=A&id=2&ui=0 | 100% | 480px", 'link with &amp;' );

// a print's text may hold anything
check( shown( '<div data-kuedro="viewer" data-print="front~A&amp;B &quot;x&quot; > è"></div>' ) === "{$site}viewer/?print=front~A%26B%20%22x%22%20%3E%20%C3%A8&ui=0 | 100% | 480px", 'signs in a text' );

// what is refused
foreach ( array( '', 'ciao', 'https://example.com/viewer/?id=1', "{$site}index.html", 'https://example.com/?u=' . $site . 'viewer/', '<iframe src="javascript:alert(1)"></iframe>', '<script src="https://example.com/x.js"></script>' ) as $bad ) {
	check( null === shown( $bad ), 'refused: ' . $bad );
}
$html = View::from_code( '<div data-kuedro="viewer" data-goal=\'"><script>alert(1)</script>\' data-width="1px;background:url(x)" onclick="x()"></div>' )->html();
check( false === strpos( $html, '<script' ) && false === strpos( $html, 'background' ) && false === strpos( $html, 'onclick' ), 'nothing of the pasted HTML is printed' );

$view = View::from_code( $script );
$view->set( array( 'id' => '5', 'height' => '60vh', 'width' => '' ) );
check( false !== strpos( $view->html(), 'id=5' ) && false !== strpos( $view->html(), 'width:640px;height:60vh' ), 'options that win' );

exit( $failed ? 1 : 0 );
