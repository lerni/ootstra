<?php

namespace App\Extensions;

use SilverStripe\Core\Extension;
use SilverStripe\Forms\FieldList;
use DNADesign\ElementalVirtual\Model\ElementVirtual;

/**
 * Elements are edited inline in the ElementalArea React editor, not on a CMS tree page, so
 * FluentExtension's "Locales" GridField has no working CMSEditLink and breaks the element form
 * schema (no react component for it) - remove it.
 *
 * @extends Extension<ElementVirtual>
 */
class ElementVirtualFluentCleanupExtension extends Extension
{
    public function updateCMSFields(FieldList $fields): void
    {
        $fields->removeByName('RecordLocales');
    }
}
