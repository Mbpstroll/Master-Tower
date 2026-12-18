// Dica do rodapé: o que a ferramenta ativa faz com cada botão do mouse.
import type { BuildMode, EraseWhat } from '../build/useBuildTool'
import type { FogMode } from '../fog/useFogTool'
import type { Tool } from './tools'

interface Props { tool: Tool; isHost: boolean; buildMode: BuildMode; erase: EraseWhat; fogMode: FogMode }

export default function ToolHint({ tool, isHost, buildMode, erase, fogMode }: Props) {
  return (
    <footer className="hint">
      {tool === 'select'
        ? <>Esquerdo no vazio faz a caixa de seleção · Shift soma · arraste tokens{isHost ? ' e objetos' : ''} · direito move a câmera · meio gira · roda dá zoom{isHost ? ' · Q/E giram objeto · Delete remove' : ''}</>
        : tool === 'ruler' ? <>Régua: arraste com o esquerdo de um ponto a outro (some ao soltar) · 1 quadrado = 1,5 m, diagonal conta 1 · direito move a câmera · V volta pra Selecionar</>
        : tool === 'ping' ? <>Apontar: clique com o esquerdo pra mostrar um sinal pra todos · direito move a câmera · V volta pra Selecionar</>
        : tool === 'draw' ? <>Desenhar: arraste com o esquerdo · até 10 traços seus (o 11º apaga o seu mais antigo) · E é a borracha · direito move a câmera</>
        : tool === 'erase' ? <>Borracha: clique ou passe por cima de um traço pra apagar (qualquer traço){isHost ? ' · "Limpar tudo" apaga todos' : ''} · direito move a câmera · V volta pra Selecionar</>
        : tool === 'area' ? <>Área: arraste da origem pra direção · [ e ] abrem e fecham o cone · pra remover, clique nela no Selecionar · direito move a câmera</>
        : tool === 'fog' ? <>Névoa: arraste um retângulo pra {fogMode === 'open' ? 'revelar' : 'cobrir'} · um clique pega um quadrado · os jogadores só veem o que está revelado · token de jogador sempre aparece · Esc cancela</>
        : tool === 'build' ? (buildMode === 'wall'
          ? <>Construir: arraste pelas linhas da grade · por cima de uma parede pronta, troca a cor e a altura · Esc cancela · direito move a câmera</>
          : buildMode === 'floor' ? <>Chão: arraste um retângulo · um clique põe um quadrado só · por cima de um chão pronto, troca a altura e a cor · Esc cancela · direito move a câmera</>
          : buildMode !== 'erase' ? <>{buildMode === 'door' ? 'Porta' : 'Janela'}: clique numa parede pra colocar{buildMode === 'door' && ', ou numa porta pronta pra trocar'} · arraste uma peça pra mudar de lugar{buildMode === 'door' && ' · no Selecionar, clique na porta pra abrir e fechar'} · Esc cancela</>
          : erase === 'floor' ? <>Apagar chão: arraste um retângulo · tokens, objetos e paredes descem junto · Esc cancela · direito move a câmera</>
          : <>Apagar: clique ou arraste por cima (o que ficar vermelho sai ao soltar) · porta e janela saem sem levar a parede · Esc cancela · direito move a câmera</>)
        : <>Mover: botão esquerdo arrasta a câmera · direito gira · roda dá zoom · tokens{isHost ? ' e objetos' : ''} travados · V volta pra Selecionar</>}
    </footer>
  )
}
