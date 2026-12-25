<?php
// Stands in for the shared account service: the test says who is signed in.
function signedIn(): ?array { return $GLOBALS['visitor']; }
function end_(): void { $GLOBALS['ended']++; $GLOBALS['visitor'] = null; }
