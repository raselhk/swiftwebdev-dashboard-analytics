<?php
/**
 * Themes: Classic, Dark and Match my device. Add-ons add more through the swiftdash_themes filter.
 * Saved per user (user meta swiftdash_theme). Applied as data-sd-theme on the .swiftdash root and as
 * body class sd-theme-<key> in wp-admin and on the front end, so the admin menu and the toolbar follow it.
 * Token sets: assets/css/tokens.css (.swiftdash), admin-menu.css (--sdm-*), toolbar.css (--sdtb-*).
 *
 * @package SwiftWebDevDashboard
 */

defined( 'ABSPATH' ) || exit;

/**
 * Registered themes.
 *
 * @return array[] Key => array( label, scheme, swatch ).
 */
function swiftdash_themes() {
	/**
	 * Filters the themes a user can pick. A theme needs a token set on .swiftdash[data-sd-theme="<key>"],
	 * plus body.sd-theme-<key> sets for the admin menu (--sdm-*) and toolbar (--sdtb-*) tokens.
	 *
	 * @param array $themes Key => array(
	 *     'label'  => Name shown in the picker,
	 *     'scheme' => 'light' or 'dark' ('auto' for Match my device, which follows the device),
	 *     'swatch' => Three hex colors for the picker: page, card, accent.
	 * ).
	 */
	return (array) apply_filters(
		'swiftdash_themes',
		array(
			'classic' => array(
				'label'  => __( 'Classic', 'swiftwebdev-dashboard-analytics' ),
				'scheme' => 'light',
				'swatch' => array( '#f5f7fb', '#ffffff', '#4f5bff' ),
			),
			'dark'    => array(
				'label'  => __( 'Dark', 'swiftwebdev-dashboard-analytics' ),
				'scheme' => 'dark',
				'swatch' => array( '#0e1522', '#172031', '#8f98ff' ),
			),
			'auto'    => array(
				'label'  => __( 'Match my device', 'swiftwebdev-dashboard-analytics' ),
				'scheme' => 'auto',
				'swatch' => array( '#f5f7fb', '#0e1522', '#4f5bff' ), // Light page, dark page, accent: drawn as two halves.
			),
		)
	);
}

/**
 * A user's theme key. Falls back to classic when the saved theme is no longer registered
 * (for example a PRO theme after PRO was deactivated).
 *
 * @param int $user_id User ID, 0 for the current user.
 * @return string
 */
function swiftdash_user_theme( $user_id = 0 ) {
	$user_id = $user_id ? (int) $user_id : get_current_user_id();
	// The saved key is read once per request, so the body class (read early) and data-sd-theme (read later) agree
	// even when a save from the page the user just left lands in between. A save in this request resets it.
	$key = wp_cache_get( $user_id, 'swiftdash_theme' );
	if ( false === $key ) {
		$key = $user_id ? (string) get_user_meta( $user_id, 'swiftdash_theme', true ) : '';
		wp_cache_set( $user_id, $key, 'swiftdash_theme' );
	}
	return isset( swiftdash_themes()[ $key ] ) ? $key : 'classic';
}
wp_cache_add_non_persistent_groups( 'swiftdash_theme' ); // Per request only, also with a persistent object cache.

/**
 * Register POST swiftdash/v1/theme { theme }: saves the current user's theme.
 */
function swiftdash_theme_routes() {
	register_rest_route(
		'swiftdash/v1',
		'/theme',
		array(
			'methods'             => WP_REST_Server::CREATABLE,
			'permission_callback' => function () {
				return current_user_can( swiftdash_capability() );
			},
			'callback'            => 'swiftdash_theme_rest',
			'args'                => array(
				'theme' => array(
					'type'     => 'string',
					'required' => true,
					'enum'     => array_map( 'strval', array_keys( swiftdash_themes() ) ),
				),
			),
		)
	);
}
add_action( 'rest_api_init', 'swiftdash_theme_routes' );

/**
 * POST /theme handler.
 *
 * @param WP_REST_Request $request Request.
 * @return WP_REST_Response
 */
function swiftdash_theme_rest( $request ) {
	update_user_meta( get_current_user_id(), 'swiftdash_theme', $request['theme'] );
	wp_cache_delete( get_current_user_id(), 'swiftdash_theme' );
	return rest_ensure_response( array( 'theme' => swiftdash_user_theme() ) );
}

/**
 * Body class in wp-admin: the admin menu reads its colors from it.
 *
 * @param string $classes Space-separated classes.
 * @return string
 */
function swiftdash_theme_admin_body_class( $classes ) {
	return $classes . ' sd-theme-' . sanitize_html_class( swiftdash_user_theme() );
}
add_filter( 'admin_body_class', 'swiftdash_theme_admin_body_class' );

/**
 * Body class on the front end for logged-in users: the toolbar items read their colors from it.
 *
 * @param string[] $classes Classes.
 * @return string[]
 */
function swiftdash_theme_body_class( $classes ) {
	if ( is_user_logged_in() ) {
		$classes[] = 'sd-theme-' . sanitize_html_class( swiftdash_user_theme() );
	}
	return $classes;
}
add_filter( 'body_class', 'swiftdash_theme_body_class' );

/**
 * Inline style with a theme's swatch colors: --sd-sw-1 (page), --sd-sw-2 (card), --sd-sw-3 (accent).
 *
 * @param array $theme Theme from swiftdash_themes().
 * @return string
 */
function swiftdash_theme_swatch_style( $theme ) {
	$style = '';
	foreach ( array_slice( array_values( isset( $theme['swatch'] ) ? (array) $theme['swatch'] : array() ), 0, 3 ) as $i => $color ) {
		$color  = sanitize_hex_color( $color );
		$style .= $color ? '--sd-sw-' . ( $i + 1 ) . ':' . $color . ';' : '';
	}
	return $style;
}

/**
 * Settings card "Appearance": one swatch tile per theme. Picking one applies it at once and saves it (app.js).
 */
function swiftdash_render_theme_card() {
	$current = swiftdash_user_theme();
	?>
	<section class="sd-card" id="sd-appearance" aria-labelledby="sd-appearance-title">
		<div class="sd-card__head">
			<h2 class="sd-card__title" id="sd-appearance-title"><?php esc_html_e( 'Appearance', 'swiftwebdev-dashboard-analytics' ); ?></h2>
		</div>
		<div class="sd-card__body">
			<fieldset class="sd-themes">
				<legend class="sd-field__help"><?php esc_html_e( 'Choose how SWD Dashboard looks for you. The left menu and the toolbar follow it. It changes right away and is saved for your account only. Match my device switches between Classic and Dark with your device setting.', 'swiftwebdev-dashboard-analytics' ); ?></legend>
				<div class="sd-themes__grid">
					<?php foreach ( swiftdash_themes() as $key => $theme ) : ?>
						<label class="sd-theme sd-theme--<?php echo esc_attr( sanitize_html_class( $key ) ); ?>">
							<input type="radio" class="sd-theme__input" name="sd-theme" value="<?php echo esc_attr( $key ); ?>" data-label="<?php echo esc_attr( $theme['label'] ); ?>" <?php checked( $current, (string) $key ); ?>>
							<span class="sd-theme__preview" style="<?php echo esc_attr( swiftdash_theme_swatch_style( $theme ) ); ?>" aria-hidden="true"></span>
							<span class="sd-theme__label"><?php echo esc_html( $theme['label'] ); ?><?php echo wp_kses( swiftdash_icon( 'check-circle-fill', 'sd-theme__check' ), swiftdash_icon_kses() ); ?></span>
						</label>
					<?php endforeach; ?>
				</div>
			</fieldset>
			<?php swiftdash_render_pro_tip( __( 'PRO adds five gradient themes: Aurora, Sunset, Ocean, Forest and Midnight', 'swiftwebdev-dashboard-analytics' ), 'themes' ); ?>
		</div>
	</section>
	<?php
}

/**
 * Quick switch in the user menu: one swatch button per theme, the current theme's name beside the heading.
 */
function swiftdash_render_theme_quick() {
	$themes  = swiftdash_themes();
	$current = swiftdash_user_theme();
	?>
	<div class="sd-theme-quick">
		<p class="sd-menu__group sd-theme-quick__head">
			<span id="sd-theme-quick-label"><?php esc_html_e( 'Theme', 'swiftwebdev-dashboard-analytics' ); ?></span>
			<span class="sd-theme-quick__name" data-sd-theme-name><?php echo esc_html( $themes[ $current ]['label'] ); ?></span>
		</p>
		<div class="sd-theme-quick__list" role="group" aria-labelledby="sd-theme-quick-label">
			<?php foreach ( $themes as $key => $theme ) : ?>
				<button type="button" class="sd-theme-quick__btn sd-theme--<?php echo esc_attr( sanitize_html_class( $key ) ); ?>" data-sd-theme-pick="<?php echo esc_attr( $key ); ?>" data-label="<?php echo esc_attr( $theme['label'] ); ?>" aria-pressed="<?php echo $current === (string) $key ? 'true' : 'false'; ?>" aria-label="<?php echo esc_attr( $theme['label'] ); ?>" title="<?php echo esc_attr( $theme['label'] ); ?>">
					<span class="sd-theme__preview" style="<?php echo esc_attr( swiftdash_theme_swatch_style( $theme ) ); ?>" aria-hidden="true"></span>
				</button>
			<?php endforeach; ?>
		</div>
	</div>
	<?php
}
