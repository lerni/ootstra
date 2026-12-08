<?php

namespace App\Extensions;

use TractorCow\Robots\Robots;
use App\Models\SlugHolderPage;
use SilverStripe\Core\Extension;

/**
 * Excludes active SlugHolderPages (those with an assigned ManagedModel) from
 * robots.txt Disallow rules even when ShowInSearch is false, so nested items
 * such as JobPostings remain crawlable.
 *
 * @extends Extension<Robots>
 */
class RobotsSlugHolderExtension extends Extension
{
    /**
     * @param array<int, string> $urls
     */
    protected function updateDisallowedUrls(array &$urls): void
    {
        if (!Robots::config()->get('disallow_unsearchable')) {
            return;
        }

        $holders = SlugHolderPage::get()
            ->filter(['ShowInSearch' => false])
            ->exclude('ManagedModel', [null, '']);

        $holderLinks = [];
        foreach ($holders as $holder) {
            if ($holder->ManagedModel && class_exists($holder->ManagedModel)) {
                $holderLinks[] = $holder->Link();
            }
        }

        if ($holderLinks !== []) {
            $urls = array_values(array_diff($urls, $holderLinks));
        }
    }
}
