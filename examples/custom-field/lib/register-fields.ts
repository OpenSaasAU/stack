'use client'

import { registerFieldComponent } from '@opensaas/stack-ui/fields'
import { ColorPickerField } from '../components/ColorPickerField'
import { SlugField } from '../components/SlugField'

registerFieldComponent('color', ColorPickerField)
registerFieldComponent('slug', SlugField)
