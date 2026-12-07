<?php
/**
 * Curly Projects shortcodes: [project_links] and [project_services].
 *
 * Designed for use inside an Oxygen 6 Post Loop item (they default to the
 * current loop post), but they work anywhere a post id is available.
 *
 * @package CurlyProjects
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_shortcode( 'project_links', 'curly_projects_links_shortcode' );
add_shortcode( 'project_services', 'curly_projects_services_shortcode' );
add_shortcode( 'project_nav', 'curly_projects_nav_shortcode' );

/**
 * Resolve the post id a shortcode should read from.
 *
 * @param array $atts Shortcode attributes.
 * @return int
 */
function curly_projects_shortcode_post_id( $atts ) {
	if ( ! empty( $atts['id'] ) ) {
		return (int) $atts['id'];
	}

	$current = get_the_ID();
	return $current ? (int) $current : 0;
}

/**
 * Return a project's links, falling back to the primary URL.
 *
 * @param int  $post_id       Post id.
 * @param bool $with_primary  Include `_project_url` when the repeater is empty.
 * @return array[] Each item: label, url, target.
 */
function curly_projects_get_links( $post_id, $with_primary = true ) {
	$links = get_post_meta( $post_id, '_project_links', true );

	// Normalize a JSON string (e.g. written by a CLI/import that stored the
	// raw string) into the array shape the shortcode renders.
	if ( is_string( $links ) && '' !== trim( $links ) ) {
		$decoded = json_decode( $links, true );
		$links   = is_array( $decoded ) ? $decoded : array();
	}

	if ( ! is_array( $links ) ) {
		$links = array();
	}

	if ( empty( $links ) && $with_primary ) {
		$primary = get_post_meta( $post_id, '_project_url', true );
		if ( $primary ) {
			$links = array(
				array(
					'label'  => '',
					'url'    => $primary,
					'target' => '_blank',
				),
			);
		}
	}

	return $links;
}

/**
 * [project_links] — render the links repeater as a row of mini links.
 *
 * Attributes:
 *   id             Post id (defaults to the current post).
 *   class          Container class. Default `mini-link-row`.
 *   link_class     Anchor class. Default `mini-link hover-slide-up`.
 *   fallback_label Label used when a row has no label. Default `Visit website`.
 *
 * @param array $atts Shortcode attributes.
 * @return string
 */
function curly_projects_links_shortcode( $atts ) {
	$atts = shortcode_atts(
		array(
			'id'             => 0,
			'class'          => 'mini-link-row',
			'link_class'     => 'mini-link hover-slide-up',
			'fallback_label' => 'Visit website',
		),
		$atts,
		'project_links'
	);

	$post_id = curly_projects_shortcode_post_id( $atts );
	if ( ! $post_id ) {
		return '';
	}

	$links = curly_projects_get_links( $post_id );
	if ( empty( $links ) ) {
		return '';
	}

	$out = '';
	foreach ( $links as $link ) {
		$url = isset( $link['url'] ) ? $link['url'] : '';
		if ( '' === $url ) {
			continue;
		}

		$label = isset( $link['label'] ) && '' !== trim( (string) $link['label'] )
			? $link['label']
			: $atts['fallback_label'];

		$target = ( isset( $link['target'] ) && '_self' === $link['target'] ) ? '_self' : '_blank';
		$rel    = '_blank' === $target ? ' rel="noopener"' : '';

		$out .= sprintf(
			'<a class="%1$s" href="%2$s" target="%3$s"%4$s>%5$s</a>',
			esc_attr( $atts['link_class'] ),
			esc_url( $url ),
			esc_attr( $target ),
			$rel,
			esc_html( $label )
		);
	}

	if ( '' === $out ) {
		return '';
	}

	return sprintf( '<div class="%s">%s</div>', esc_attr( $atts['class'] ), $out );
}

/**
 * [project_services] — render a project's terms, joined by a separator.
 *
 * Attributes:
 *   id        Post id (defaults to the current post).
 *   taxonomy  `project_service` (default) or `project_type`.
 *   sep       Separator between terms. Default ` • `.
 *   link      `1` to link each term to its (rewrite-disabled, so rarely used)
 *             term archive. Default `0`.
 *   class     Wrapper class.
 *
 * @param array $atts Shortcode attributes.
 * @return string
 */
function curly_projects_services_shortcode( $atts ) {
	$atts = shortcode_atts(
		array(
			'id'       => 0,
			'taxonomy' => 'project_service',
			'sep'      => ' • ',
			'link'     => 0,
			'class'    => 'project-services',
		),
		$atts,
		'project_services'
	);

	$post_id = curly_projects_shortcode_post_id( $atts );
	if ( ! $post_id ) {
		return '';
	}

	$taxonomy = in_array( $atts['taxonomy'], array( 'project_service', 'project_type' ), true )
		? $atts['taxonomy']
		: 'project_service';

	$terms = get_the_terms( $post_id, $taxonomy );
	if ( empty( $terms ) || is_wp_error( $terms ) ) {
		return '';
	}

	$names = array();
	foreach ( $terms as $term ) {
		if ( $atts['link'] ) {
			$names[] = sprintf(
				'<a href="%s">%s</a>',
				esc_url( get_term_link( $term ) ),
				esc_html( $term->name )
			);
		} else {
			$names[] = esc_html( $term->name );
		}
	}

	return sprintf(
		'<span class="%s">%s</span>',
		esc_attr( $atts['class'] ),
		implode( esc_html( $atts['sep'] ), $names )
	);
}

/**
 * Return every published project id, in portfolio order.
 *
 * Uses the same `menu_order` ordering Post Types Order writes (title breaks
 * ties) rather than post dates, so prev/next matches the Projects page.
 *
 * @return int[]
 */
function curly_projects_ordered_ids() {
	return array_map(
		'intval',
		get_posts(
			array(
				'post_type'              => 'projects',
				'post_status'            => 'publish',
				'posts_per_page'         => -1,
				'fields'                 => 'ids',
				'orderby'                => array(
					'menu_order' => 'ASC',
					'title'      => 'ASC',
				),
				'no_found_rows'          => true,
				'update_post_meta_cache' => false,
				'update_post_term_cache' => false,
			)
		)
	);
}

/**
 * [project_nav] — previous / next project links.
 *
 * Attributes:
 *   id    Post id (defaults to the current post).
 *   wrap  `1` to wrap around from the last project to the first and back.
 *         Default `1`.
 *   class Wrapper class. Default `csc-project-nav`.
 *
 * @param array $atts Shortcode attributes.
 * @return string
 */
function curly_projects_nav_shortcode( $atts ) {
	$atts = shortcode_atts(
		array(
			'id'    => 0,
			'wrap'  => 1,
			'class' => 'csc-project-nav',
		),
		$atts,
		'project_nav'
	);

	$post_id = curly_projects_shortcode_post_id( $atts );
	if ( ! $post_id ) {
		return '';
	}

	$ids = curly_projects_ordered_ids();
	$count = count( $ids );
	$index = array_search( (int) $post_id, $ids, true );

	if ( 0 === $count || false === $index ) {
		return '';
	}

	$wrap = (bool) $atts['wrap'];
	$prev = $index - 1;
	$next = $index + 1;

	if ( $prev < 0 ) {
		$prev = $wrap ? $count - 1 : null;
	}
	if ( $next >= $count ) {
		$next = $wrap ? 0 : null;
	}

	$items = array(
		'prev' => array(
			'id'    => $prev,
			'label' => 'Previous project',
			'class' => 'csc-project-nav__link csc-project-nav__link--prev',
		),
		'next' => array(
			'id'    => $next,
			'label' => 'Next project',
			'class' => 'csc-project-nav__link csc-project-nav__link--next',
		),
	);

	$out = '';
	foreach ( $items as $key => $item ) {
		if ( null === $item['id'] || $item['id'] === (int) $post_id ) {
			continue;
		}

		$target_id = $ids[ $item['id'] ];
		$arrow     = 'prev' === $key ? '&larr;' : '&rarr;';

		$out .= sprintf(
			'<a class="%1$s" href="%2$s" rel="%3$s"><span class="csc-project-nav__dir"><span class="csc-project-nav__arrow" aria-hidden="true">%4$s</span><span class="csc-project-nav__label">%5$s</span></span><span class="csc-project-nav__title">%6$s</span></a>',
			esc_attr( $item['class'] ),
			esc_url( get_permalink( $target_id ) ),
			'prev' === $key ? 'prev' : 'next',
			$arrow,
			esc_html( $item['label'] ),
			esc_html( get_the_title( $target_id ) )
		);
	}

	if ( '' === $out ) {
		return '';
	}

	return sprintf(
		'<nav class="%1$s" aria-label="Project navigation">%2$s</nav>',
		esc_attr( $atts['class'] ),
		$out
	);
}
