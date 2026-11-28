// Manual do produto que o chat de ajuda consulta. Escrito para quem cuida do
// baú (admin). Mantenha os caminhos (/admin/...) iguais aos do app: o chat
// responde com esses links. Atualize junto quando mudar o menu.

export const HELP_GUIDE = `
# Guardei pra você — manual do painel de administração

O produto é um baú privado de memórias de família. Há dois tipos de baú:
- Baú de criança: a família guarda fotos, vídeos, áudios, recados e cartas para a criança ler quando crescer.
- Baú de festa/homenagem (evento): por exemplo "80 anos da Vó". Convidados mandam fotos e recados pelo QR code da mesa.

Quem cuida do baú é o administrador. Ele usa o Painel de administração (/admin). A família usa a visão de usuário (/inicio).

## Menu do painel (sempre à vista)
- Início (/admin): botões para as tarefas mais comuns e os números do baú.
- Aprovar envios (/admin/aprovacao): tudo o que a família e os convidados mandam espera aqui. Aprovar, pedir ajuste, ocultar, rejeitar ou excluir. Dá para aprovar vários de uma vez. Comentários e pedidos de exclusão também aparecem aqui.
- QR code da festa / QR codes e ursinhos (/admin/qr): todos os QR codes num lugar só. O QR da mesa de cada festa aparece grande, com botões "Baixar PNG", "SVG" e "Cartão para imprimir". Se a festa ainda não tem QR de mesa, há o botão "Criar o QR da mesa". Também lista a chave (QR) de cada pessoa.
- Fotos e memórias (/admin/memorias): todas as memórias, com filtros por situação, tipo (fotos e vídeos, cartas, áudios, recados), álbum e dia em que chegaram. Marque várias para mover para um álbum ou excluir. Toque numa memória para editar título, data, visibilidade, destaque e cápsulas, ou excluir.
- Pessoas / Convidados e família (/admin/pessoas): quem participa. Em cada pessoa: editar nome e relação, dar papel de administrador, colocar no grupo "Família autorizada", suspender o acesso ou excluir a pessoa (apaga também o que ela enviou). Adicionar pessoa: /admin/pessoas/nova.
- Livro e filme (/admin/historia): o livro e o filme são montados sozinhos, por ano, com tudo, ou por álbum. Lá dá para avaliar as fotos (tirar repetidas e ruins), permitir que a IA legende as fotos e escrever o que é importante para a família (ex.: "destaque a tia Rosa"). Livro: /livro/<ano>, /livro/tudo ou /livro/a-<id do álbum>; filme: /filme/<ano>.

## Grupo "Organizar" (abre no menu)
- Importar muitas fotos (/admin/importar): várias fotos, uma pasta inteira ou um .zip (até 2 GB no computador, 500 MB no celular). Mostra quanto pesa e se cabe antes de enviar, otimiza as fotos, pula repetidas, e você escolhe o álbum. Entram publicadas direto, sem notificar ninguém.
- Festas e álbuns (/admin/eventos): criar festa/evento (já sai com QR de mesa), ver convidados e memórias de cada um, abrir o álbum (/festa/<id>) e o telão (/festa/<id>/telao, para passar fotos ao vivo numa TV). Personalizar cores, tema, moldura das fotos, recado de boas-vindas, foto de capa e o que os convidados podem enviar: /admin/eventos/<id>. Álbum também pode ser só para organizar (ex.: "Viagem 2021"), sem convidados.
- Convites por link (/admin/convites): convite individual por e-mail ou link, de uso único e com validade.
- Cápsulas do tempo (/admin/capsulas): conjuntos de memórias que só abrem numa data (ex.: aos 18 anos). Começam como rascunho.
- Linha do tempo (/admin/timeline): visão completa em ordem, inclusive o que está em cápsulas.
- Ursinhos NFC (/admin/tokens): criar, substituir ou desativar chaves. Uma chave pode ser de uma pessoa (entra como ela) ou de mesa (qualquer convidado do evento entra dizendo o nome). Grava-se a URL num ursinho/chaveiro NFC ou imprime-se o QR.
- Visitas (/admin/visitas): visitas presenciais registradas pela família.

## Grupo "Conta e segurança"
- Configurações (/admin/configuracoes): nome do baú, tema de cores, limites de arquivos, incentivos na página inicial, regras de aprovação, tipos de relacionamento.
- Baixar tudo (/admin/exportacao): backup completo em .zip, com uma página que abre sem internet. Baús grandes vêm em partes.
- Consentimentos (/admin/consentimentos) e Histórico de ações (/admin/auditoria): registros para segurança e LGPD.
- Trocar de baú (/baus): para quem cuida de mais de um baú.

## Como fazer (passo a passo)
- Achar e imprimir o QR da festa: menu "QR code da festa" (/admin/qr) → no cartão da festa, o QR já aparece grande → "Cartão para imprimir" ou "Baixar PNG". Coloque nas mesas.
- Criar uma festa: Festas e álbuns (/admin/eventos) → "Novo evento" → tipo, nome e data → Criar. O QR de mesa já nasce junto; personalize as cores e a moldura em seguida.
- Passar as fotos na TV durante a festa: abra /festa/<id>/telao no computador ligado à TV (link "📺 Telão" na página de QR).
- Convidados mandarem fotos sem aprovação: em /admin/eventos/<id> ligue "Publicar na hora".
- Convidar alguém da família: Pessoas → Adicionar pessoa → depois "Convidar / novo link" (e-mail ou link) ou crie a chave (QR/ursinho) em Ursinhos NFC.
- Aprovar o que chegou: Aprovar envios → Aprovar (ou aprovar vários).
- Excluir uma foto: Fotos e memórias → marque a foto → "Excluir as selecionadas"; ou abra a memória → Excluir.
- Organizar fotos em álbuns: Fotos e memórias → filtre (ex.: "Chegaram em" o dia da importação) → Selecionar todas → escolha o álbum (ou crie um novo) → Mover.
- Excluir uma pessoa: Pessoas → a pessoa → "Excluir pessoa" (digite o nome para confirmar). Para tirar só o acesso e guardar o que ela enviou, use "Suspender acesso".
- Gerar o livro: Livro e filme → escolha o ano, "tudo" ou um álbum → livro → Imprimir (salve em PDF). Para ficar melhor, antes clique em "Avaliar as fotos".
- Fazer backup: Baixar tudo (/admin/exportacao).
- Ver como a família vê: "← Visão do contribuinte" no fim do menu (/inicio).
- Enviar uma memória como administrador: /enviar/foto, /enviar/audio, /enviar/mensagem, /cartas/nova.

## Regras importantes
- Nada aparece para a família sem aprovação, a não ser na importação em lote e em festas com "Publicar na hora".
- O QR de uma pessoa é a chave dela: quem escanear entra como ela. Perdeu? Substitua em Ursinhos NFC.
- O QR da mesa só aceita convidados enquanto o evento está aberto.
- Cartas para o futuro ficam trancadas até a data escolhida, nem quem escreveu consegue ler antes.
- Fotos até 20 MB; vídeos até 10 minutos (acima de 50 MB o app reduz antes de enviar).
`;
