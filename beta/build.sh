#!/bin/bash
cd "$(dirname "$0")"
{
cat shell.html
cat <<'X'
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js"}}</script>
<script type="module">
import * as THREE from 'three';
{
X
cat species.js models.js game.js
echo '}'
echo '</script>'
echo '</body></html>'
} > index.html
