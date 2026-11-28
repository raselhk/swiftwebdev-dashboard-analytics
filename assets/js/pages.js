/* SWD Dashboard: tab switching for the Top pages card (click, arrow keys, Home and End). */
( function () {
	function select( tab ) {
		tab.closest( '[role="tablist"]' ).querySelectorAll( '[role="tab"]' ).forEach( function ( t ) {
			var on = t === tab;
			t.setAttribute( 'aria-selected', String( on ) );
			t.tabIndex = on ? 0 : -1;
			document.getElementById( t.getAttribute( 'aria-controls' ) ).hidden = ! on;
		} );
	}
	document.addEventListener( 'click', function ( e ) {
		var tab = e.target.closest( '[data-sd-tabs] [role="tab"]' );
		if ( tab ) {
			select( tab );
		}
	} );
	document.addEventListener( 'keydown', function ( e ) {
		var tab = e.target.closest( '[data-sd-tabs] [role="tab"]' ), tabs, i;
		if ( ! tab || ! [ 'ArrowLeft', 'ArrowRight', 'Home', 'End' ].includes( e.key ) ) {
			return;
		}
		tabs = Array.from( tab.parentNode.querySelectorAll( '[role="tab"]' ) );
		i = tabs.indexOf( tab );
		i = 'Home' === e.key ? 0 : 'End' === e.key ? tabs.length - 1 : ( i + ( 'ArrowRight' === e.key ? 1 : -1 ) + tabs.length ) % tabs.length;
		e.preventDefault();
		tabs[ i ].focus();
		select( tabs[ i ] );
	} );
}() );
