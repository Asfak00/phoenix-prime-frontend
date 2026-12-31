<?php
require __DIR__.'/app/core.php';
$p=$argv[1]??''; if(strlen($p)<10) exit("Usage: php set-password.php <at least 10 characters>\n");
q("REPLACE INTO settings VALUES('password',?)",[password_hash($p,PASSWORD_DEFAULT)]); echo "Saved\n";
