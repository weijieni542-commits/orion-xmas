import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /[/\\]three[/\\]build[/\\]three\.core\.js$/, priority: 30 },
            { name: 'three-webgl', test: /[/\\]three[/\\]build[/\\]three\.module\.js$/, priority: 20 },
            { name: 'three-addons', test: /[/\\]three[/\\]examples[/\\]jsm[/\\]/, priority: 10 },
          ],
        },
      },
    },
  },
})
