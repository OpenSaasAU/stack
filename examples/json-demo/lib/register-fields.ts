'use client'

import { registerFieldComponent } from '@opensaas/stack-ui/fields'
import { JsonEditor } from '../components/JsonEditor'
import { TaxonomyField } from '../components/TaxonomyField'

registerFieldComponent('jsonEditor', JsonEditor)

registerFieldComponent('taxonomy', TaxonomyField)
