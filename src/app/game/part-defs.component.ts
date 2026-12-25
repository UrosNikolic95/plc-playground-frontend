import { Component } from '@angular/core';

/** The gradients the part drawings refer to by id. A page showing live parts needs them once. */
@Component({
  selector: 'app-part-defs',
  template: `
    <svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <linearGradient id="gR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3e7e9"/><stop offset=".55" stop-color="#a9b0b4"/><stop offset="1" stop-color="#cfd4d7"/></linearGradient>
    <linearGradient id="gA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#dfe3e5"/><stop offset="1" stop-color="#a7aeb3"/></linearGradient>
    <linearGradient id="gB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a4045"/><stop offset="1" stop-color="#23272a"/></linearGradient>
    <linearGradient id="gM" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7ea3c8"/><stop offset="1" stop-color="#46698d"/></linearGradient>
    <pattern id="gPE" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#ffd200"/><rect width="4" height="8" fill="#17a046"/></pattern>
    </defs></svg>
  `,
})
export class PartDefsComponent {}
