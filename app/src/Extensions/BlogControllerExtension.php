<?php

namespace App\Extensions;

use App\Schema\SchemaBuilder;
use App\Schema\SchemaRegistry;
use SilverStripe\Core\Extension;
use App\Schema\SchemaIdentifiers;
use SilverStripe\Blog\Model\Blog;
use SilverStripe\Control\HTTPRequest;
use SilverStripe\Blog\Model\BlogController;

/**
 * Upgrades the canonical Blog index view to CollectionPage + ItemList
 * after the controller action has populated PaginatedList().
 * Filtered and paginated views canonicalise to the base page, so they keep WebPage.
 *
 * @extends Extension<BlogController>
 */
class BlogControllerExtension extends Extension
{
    public function afterCallActionHandler(HTTPRequest $request, string $action, mixed $result): void
    {
        if ($action !== 'index' || (int) $request->getVar('start') > 0) {
            return;
        }

        $controller = $this->getOwner();
        $blog = $controller->data();
        if (!$blog instanceof Blog || !$blog->exists()) {
            return;
        }

        $entries = [];
        foreach ($controller->PaginatedList() as $post) {
            $url = $post->AbsoluteLink();
            if (!$url) {
                continue;
            }
            $entries[] = [
                'id' => SchemaIdentifiers::articleId($url),
                'name' => (string) $post->Title,
                'url' => $url,
                'type' => 'BlogPosting',
            ];
        }

        if (!$entries) {
            return;
        }

        $baseUrl = $blog->AbsoluteLink();
        $listId = SchemaIdentifiers::itemListId($baseUrl);
        $list = SchemaBuilder::itemList($listId, (string) $blog->Title, $entries);
        if (!$list) {
            return;
        }

        $webPageId = SchemaIdentifiers::webPageId($baseUrl);
        $list->setProperty('mainEntityOfPage', ['@id' => $webPageId]);

        SchemaRegistry::add($list);
        SchemaRegistry::add([
            '@id' => $webPageId,
            '@type' => 'CollectionPage',
            'mainEntity' => ['@id' => $listId],
        ]);
    }
}
