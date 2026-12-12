<?php
// Modelo da configuração. NÃO coloque a config real no repositório.
// No Hostinger, copie para /home/<usuario>/novameta-config.php (fora do public_html)
// e preencha com os dados do banco criado no hPanel (Bancos de dados → MySQL).
return [
  'db' => [
    'host' => '127.0.0.1',          // sempre local: o app roda no mesmo servidor do MySQL
    'nome' => 'u000000000_novameta',
    'usuario' => 'u000000000_app',
    'senha' => 'troque-esta-senha',
  ],
  'sessao_dias' => 14,              // tempo até pedir login de novo
  'cookie_seguro' => true,          // false só em teste local sem https
];
