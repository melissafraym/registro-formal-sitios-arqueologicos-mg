# registro-formal-sitios-arqueologicos-mg

Mapa web e painel sobre o que acompanha o registro formal de sítios arqueológicos no cadastro do IPHAN (SICG) em Minas Gerais.
Projeto final do Future Tech Leaders Brasil, Space Tech Bootcamp 2026.

**Mapa web:** https://melissafraym.github.io/registro-formal-sitios-arqueologicos-mg/

Mapa web que mostra, por município, quais sítios arqueológicos de Minas Gerais têm **registro formal** no cadastro do IPHAN
(SICG) e o que acompanha esse registro: o preenchimento da ficha, o lugar ou a origem do cadastro. Interface em português do Brasil.

**Nenhuma coordenada de sítio é publicada:** o site mostra somas por município e região e, para cada sítio, apenas o que a
ficha do IPHAN já traz (nome, município, período e código), sem link para o SICG, que exibe a localização exata.

**Dados:** o cadastro de sítios do IPHAN/SICG vem já compilado no repositório [iphan-sicg-br](https://github.com/vgeorge/iphan-sicg-br),
de vgeorge (arquivo `data/sites.parquet`, commit `10d0393`). Desse repositório usa-se apenas o arquivo de dados em parquet; todo o processamento e o site são deste projeto de autoria própria.

## Objetivo

Todo sítio arqueológico é protegido pela Lei nº 3.924/1961 pelo simples fato de existir. Aqui, **registro formal** é uma
definição operacional: o sítio tem ao menos um ato de proteção associado na ficha do SICG (campo `protecoes`).

**Por que isso importa.** Um sítio com ficha completa (período, área delimitada e ato de proteção) é reconhecido com mais
facilidade nos processos de **licenciamento ambiental**, nos **estudos de impacto** e na **fiscalização**, o que reduz
dúvidas sobre a sua extensão e relevância e o risco de ser ignorado diante de uma obra. Sem registro formal, o sítio continua
protegido por lei, mas a proteção passa a depender de verificações caso a caso, e ele fica mais vulnerável na prática.
Saber onde estão as lacunas e o que as produz ajuda a priorizar ações de gestão (ODS 11, meta 11.4).

Dos 2.635 sítios de MG, 1.361 (52%) têm registro formal. O projeto testa três hipóteses:

- **H1** O registro acompanha a atualização das fichas antigas, sobretudo o período.
- **H2** A associação com a altitude desaparece entre sítios de um mesmo município.
- **H3** O registro varia conforme a origem do cadastro e entre municípios.

Um achado orienta tudo: **1.152 sítios (44%) têm a mesma data de cadastro, 10/05/2019**, com fichas enxutas. A mesma data
reúne 43% dos sítios do Brasil, o que sugere uma carga em massa, provavelmente a migração do antigo CNSA para o SICG
(hipótese, sem documento oficial que a confirme).

**Fundamentação** 
O uso de SIG na arqueologia brasileira consolidou-se tanto em mapeamentos regionais quanto em modelos preditivos de ocorrência de sítios. Hissa e Isnardis (2022), ao mapear os sítios pré-coloniais de Minas Gerais a partir dos cadastros oficiais, evidenciam lacunas e heterogeneidade no preenchimento das fichas, problema do qual este trabalho parte. Fonseca (2018) alerta que a distribuição conhecida dos sítios reflete o viés de amostragem das pesquisas, e Merencio (2020) recomenda cautela com modelos preditivos que tomam esses dados como retrato da ocupação. Por isso, em vez de prever onde há sítios, o projeto analisa o próprio cadastro, para entender o que acompanha o registro formal.

### Resultados

| | Comparação | % com registro | Razão de chances | Leitura |
|---|---|---|---|---|
| H3 | Lote 2019 (1.152) x demais (1.483) | 5,2% x 87,7% | 0,01 | A origem do cadastro é o fator mais forte |
| H1 | No lote: com período (51) x sem | 98,0% x 0,9% | muito acima de 1* | Quem ganhou período quase sempre ganhou registro |
| H1 | No lote: com polígono (219) x sem | 9,1% x 4,3% | 2,27 | Associação fraca |
| H2 | Fora do lote: acima x abaixo de 774 m | 74% a 95% por faixa | 1,18 | Quase sem associação |
| H2 | Fora do lote: dentro de 12 municípios | — | 0,05 a 17 | Vai para os dois lados: pesa o lugar, não a altitude |

\* O caderno mostra 3.499,73: com só 1 sítio sem registro entre os 51, o número indica associação quase completa, não uma estimativa precisa.

105 sítios já têm ficha completa e continuam sem registro: aparecem no mapa como **casos a verificar** (50 municípios).

## Estrutura

```
cadernos/                       processamento em Python (Google Colab), rodar em ordem
  fase_1.ipynb                  1. baixa o cadastro, recorta MG, limpa coordenadas, cria as variáveis
  dem_altitude.ipynb            2. altitude de cada sítio pelo Copernicus DEM GLO-30 (30 m)
  hipoteses.ipynb               3. junção com municípios do IBGE, testes H1–H3, gráficos e mapa Folium
  dados_webgis.ipynb            4. gera os arquivos do site em docs/dados, sem coordenadas
docs/                           site estático (GitHub Pages)
  index.html                    capa de busca, pergunta da pesquisa e painel com o mapa
  app.js                        filtros, troca de escala com o zoom, fichas e gráficos (MapLibre GL)
  estilo.css, maplibre-gl.css   aparência
  dados/
    sitios.json                 uma linha por sítio, SEM latitude e longitude
    municipios.geojson          853 municípios (IBGE 2025)
    imediatas.geojson           70 regiões imediatas
    intermediarias.geojson      13 regiões intermediárias
    estados.geojson             estados vizinhos (fundo)
    resultados.json             números das hipóteses
    municipios_agregado.parquet tabela por município
requirements.txt                bibliotecas Python (para rodar fora do Colab)
```

## Como instalar

**No Google Colab (recomendado):** nada a instalar. Os cadernos instalam o que falta
(ex.: `!pip install -q pystac-client rasterio` em `dem_altitude`). Antes de rodar:

1. Criar uma pasta no Drive e colocar nela as malhas do IBGE 2025
   ([Malhas Territoriais](https://www.ibge.gov.br/geociencias/organizacao-do-territorio/malhas-territoriais/15774-malhas.html)):
   `MG_UF_2025.shp` e `MG_Municipios_2025.shp`, cada um com os arquivos de mesmo nome (`.shx`, `.dbf`, `.prj`, `.cpg`).
2. Para o `dem_altitude`, criar uma conta gratuita no [Copernicus Data Space](https://dataspace.copernicus.eu), gere as chaves S3
   em <https://eodata-s3keysmanager.dataspace.copernicus.eu/panel/s3-credentials> e guarde-as nos **Secrets** do Colab (🔑)
   como `CDSE_CLIENT` e `CDSE_SECRET`. A primeira célula do caderno confere se elas estão acessíveis, mostrando só o
   tamanho e o começo da chave. Assim as chaves nunca vão para o GitHub.

**No computador:** Python 3.10+.

```bash
git clone https://github.com/melissafraym/registro-formal-sitios-arqueologicos-mg.git
cd registro-formal-sitios-arqueologicos-mg
pip install -r requirements.txt
```

Fora do Colab, trocar as linhas de `google.colab` (Drive e `userdata.get`) por um caminho local e variáveis de ambiente.

## Como executar

```bash
# O site já vem com os dados (docs/dados/ versionado), basta servir:
cd docs
python -m http.server 8000
# abra http://localhost:8000
```

Para regenerar os dados, rodar os cadernos **nesta ordem** (no Colab: Arquivo › Fazer upload de notebook, depois
Shift+Enter célula por célula). Cada um lê o que o anterior salvou em `MeuDrive/capstone`.

| Ordem | Caderno | Lê | Gera |
|---|---|---|---|
| 1 | `fase_1` | `sites.parquet` (git clone), `MG_UF_2025.shp` | `mg_sitios.parquet` |
| 2 | `dem_altitude` | `mg_sitios.parquet`, Copernicus DEM (5 a 20 min) | `mg_altitude.parquet` |
| 3 | `hipoteses` | `mg_altitude.parquet`, `MG_Municipios_2025.shp` | tabelas H1–H3, gráficos Plotly e mapa Folium em `docs/` |
| 4 | `dados_webgis` | `mg_altitude.parquet`, `MG_Municipios_2025.shp`, API do IBGE | `docs/dados/` (arquivos do site) |

Ao final, copiar **só a pasta** ` `docs/dados/` do repositório e fazer o commit. O
`hipoteses` também grava em `MeuDrive/capstone/docs/` um `index.html` simples com os gráficos, para conferência e ele não é
o site e não deve substituir o `docs/index.html` do repositório.

```
sites.parquet ─► fase_1 ─► mg_sitios.parquet ─► dem_altitude ─► mg_altitude.parquet ─┬─► hipoteses ─► tabelas e gráficos H1–H3
                                                                                     └─► dados_webgis ─► docs/dados/ ─► site
```

## Como reproduzir os resultados

Use o mesmo dado: depois do `git clone` do iphan-sicg-br, rode `git -C iphan-sicg-br checkout 10d0393`. Cada caderno
imprime os números para conferência. Eles devem ser:

- **fase_1:** 2.635 sítios · 1.361 com registro (52%) · 1.152 do lote 2019 (44%) · 105 casos a verificar · 332 municípios · 1 coordenada com erro
- **dem_altitude:** 105 tiles · 2.633 sítios com altitude · 86 a 1.608 m · mediana 774 m · média 809 m · faixas < 500 m: 212 · 500–800: 1.198 · 800–1.100: 819 · > 1.100: 404
- **hipoteses:** 2.633 sítios unidos a 853 municípios · H3 0,01 (5,2% x 87,7%) · H1 período 98,0% x 0,9% · H1 polígono 2,27 · H2 MG 1,18 · H2 em 12 municípios, de 0,05 a 17
- **dados_webgis:** 2.635 sítios em `sitios.json` · nenhuma coluna de coordenada · 853 municípios, 70 imediatas, 13 intermediárias

Dois sítios ficam fora das análises espaciais e da altitude, mas entram nas contagens gerais: *Rio Araguari 01*
(Indianópolis, longitude impossível) e *Ribeirão Santo Inácio 01* (Araçuaí, coordenada cai em Goiás). Um terceiro, *Mass 1b*
(Frutal), caiu na borda entre dois tiles do DEM e é recuperado por uma célula própria do `dem_altitude`. No site, cada sítio vai para o município **escrito na ficha** (sem usar coordenadas); a junção
espacial do `hipoteses` serve de verificação e dá valores próximos (Diamantina: 28,3% x 29,5%).

## Trechos de código

O projeto **não treina um modelo de aprendizado de máquina**, por escolha metodológica e o cadastro reflete sobretudo o
esforço de pesquisa, além de que 44% dele é um único lote quase sem período, então um modelo "aprenderia" a origem do registro.

| Etapa | Neste projeto |
|---|---|
| Preparação dos dados | baixar, recortar MG e limpar coordenadas (`fase_1`) |
| Engenharia de características | variáveis de sim/não da ficha (`fase_1`) e altitude do DEM (`dem_altitude`) |
| Exploração dos modelos | escolha da razão de chances com correção de Haldane (`hipoteses`) |
| Treinamento | não se aplica: as razões saem direto das contagens (`hipoteses`) |
| Avaliação | testes H1–H3 e verificações de robustez no lugar da validação cruzada (`hipoteses`) |

Os trechos abaixo são os dos cadernos, com comentários explicativos e a fonte de cada um: o
[ebook do curso](https://ftl-brazil-2026.github.io/ebook/), o repositório
[gis-python-basics](https://github.com/ftl-brazil-2026/gis-python-basics), a documentação oficial ou *código próprio*.

**Preparação dos dados (`fase_1`)**

```python
# git clone: ebook, Sessão 0, "Ecossistema geoespacial"
# https://ftl-brazil-2026.github.io/ebook/fundamentals_gis_rs/week0/space_tech_ecossystem.html#ecosistema-geoespacial
!git clone https://github.com/vgeorge/iphan-sicg-br.git

# pd.read_parquet: ebook, Machine Learning, "Carregar o dataset"
# https://ftl-brazil-2026.github.io/ebook/ml-dl/supervised.html#carregar-o-dataset
df = pd.read_parquet('/content/iphan-sicg-br/data/sites.parquet')   # (32227, 27): sítios do Brasil e colunas
mg = df[df['uf'] == 'MG'].copy()                                    # só Minas: 2.635 sítios

# Limpeza de coordenadas: pontos fora do retângulo de MG são marcados como erro
# gpd.read_file: gis-python-basics, python_gis_2.ipynb; total_bounds: atributo padrão do GeoPandas
uf_mg = gpd.read_file(PASTA + '/MG_UF_2025.shp').to_crs('EPSG:4326')   # contorno oficial de MG (IBGE 2025)
minx, miny, maxx, maxy = uf_mg.total_bounds                            # oeste, sul, leste, norte
mg['coord_ok'] = mg['lon'].between(minx, maxx) & mg['lat'].between(miny, maxy)
print('Coordenadas com erro:', (~mg['coord_ok']).sum())                # 1: Rio Araguari 01
```

**Engenharia de características (`fase_1` e `dem_altitude`)**

```python
# Variáveis de sim/não. Fonte: código próprio (comparações do pandas), regras da proposta
mg['registro'] = mg['protecoes'].notna()                 # tem ato de proteção no SICG
mg['poligono'] = mg['area_geojson'].notna()              # área delimitada
mg['periodo_ok'] = mg['periodo'].notna() & ~mg['periodo'].isin(['Sem classificação', 'Sítio'])   # "Sítio" é valor ruidoso
mg['lote2019'] = mg['dt_cadastro'].str.startswith('2019-05-10')   # provável carga em massa
mg['ficha_completa'] = mg['periodo_ok'] & mg['poligono']
mg['caso_verificar'] = mg['ficha_completa'] & ~mg['registro']      # 105 sítios
```

```python
# Altitude: chaves e catálogo STAC do Copernicus.
# Fonte: ebook, "Modelos Digitais de Elevação", seções "Chaves de API de acesso" e "Acessando o catálogo de imagens"
# https://ftl-brazil-2026.github.io/ebook/fundamentals_gis_rs/week3/dem.html  (aula de 08/09/2026)
# Única mudança: no Colab, as chaves vêm dos Secrets, e não de um arquivo .env
os.environ["CDSE_CLIENT"] = userdata.get("CDSE_CLIENT")
os.environ["CDSE_SECRET"] = userdata.get("CDSE_SECRET")
os.environ["AWS_S3_ENDPOINT"] = "eodata.dataspace.copernicus.eu"
os.environ["AWS_ACCESS_KEY_ID"] = os.environ.get("CDSE_CLIENT")
os.environ["AWS_SECRET_ACCESS_KEY"] = os.environ.get("CDSE_SECRET")
os.environ["AWS_HTTPS"] = "YES"
os.environ["AWS_VIRTUAL_HOSTING"] = "FALSE"
cdse_stac = "https://stac.dataspace.copernicus.eu/v1/"

# Retry e StacApiIO não estão no ebook: são do pystac-client e do urllib3 (documentação oficial).
from pystac_client.stac_api_io import StacApiIO
from urllib3 import Retry
# Se o servidor responder "ocupado" (429, 502, 503), o pedido é repetido, com tempo de espera devido a sobrecarga de pedidos.
espera = Retry(total=5, backoff_factor=5, status_forcelist=[429, 502, 503])
client = Client.open(cdse_stac, stac_io=StacApiIO(max_retries=espera))
dem = client.search(collections=["cop-dem-glo-30-dged-cog"], bbox=bbox, limit=100)
itens = list(dem.items())                                   # 105 tiles de 1° x 1° cobrem os sítios

# Muitos tiles não seriam suportados na memória do Colab, então abrir um tile por vez e ler só o pixel de cada sítio. rasterio.open e try/finally: ebook DEM.
# src.sample, documentação do rasterio, https://rasterio.readthedocs.io/en/stable/api/rasterio.io.html
mg['altitude_m'] = np.nan
for i, item in enumerate(itens, start=1):
    oeste, sul, leste, norte = item.bbox
    # sítios com coordenada válida, ainda sem altitude, dentro deste tile
    dentro = mg['coord_ok'] & mg['altitude_m'].isna() & mg['lon'].between(oeste, leste) & mg['lat'].between(sul, norte)
    if not dentro.any():
        continue
    src = rasterio.open(item.assets["data"].href)
    try:
        pontos = list(zip(mg.loc[dentro, 'lon'], mg.loc[dentro, 'lat']))   # DEM já em EPSG:4326, como os sítios
        valores = [v[0] for v in src.sample(pontos, masked=True)]
        mg.loc[dentro, 'altitude_m'] = [float(v) if v is not np.ma.masked else np.nan for v in valores]
    finally:
        src.close()

# Faixas de altitude e "alto" = acima da mediana (774 m), usado na H2. Fonte: código próprio (pd.cut do pandas)
mg['faixa_altitude'] = pd.cut(mg['altitude_m'], bins=[-1, 500, 800, 1100, 3000],
                             labels=['< 500 m', '500–800 m', '800–1.100 m', '> 1.100 m'])
mg['alto'] = mg['altitude_m'] > mg['altitude_m'].median()
```

**Exploração dos modelos: razão de chances (`hipóteses`)**

```python
# Fonte: código próprio (fórmula da tabela 2 x 2).
# 1 = sem diferença; > 1 = o grupo "sim" tem mais registro; < 1 = tem menos. Mostra associação, não causa.
def razao_de_chances(dados, grupo, desfecho='registro'):
    """Compara a chance de 'desfecho' entre grupo == True e grupo == False."""
    # correção de Haldane: +0,5 em cada casela, para não dividir por zero em grupos pequenos
    a = ((dados[grupo]) & (dados[desfecho])).sum() + 0.5    # grupo sim, com registro
    b = ((dados[grupo]) & (~dados[desfecho])).sum() + 0.5   # grupo sim, sem registro
    c = ((~dados[grupo]) & (dados[desfecho])).sum() + 0.5   # grupo não, com registro
    d = ((~dados[grupo]) & (~dados[desfecho])).sum() + 0.5  # grupo não, sem registro
    return round((a / b) / (c / d), 2)

def taxa(dados, grupo):
    """Porcentagem de sítios com registro em cada valor do grupo."""
    return (dados.groupby(grupo)['registro'].mean() * 100).round(1)
```

**Treinamento (`hipóteses`).** Não se aplica, pois não há treino, teste, validação nem hiperparâmetros. Os únicos parâmetros
são da pesquisa e estão explícitos no código: a data do lote, as faixas de altitude, o corte na mediana e o mínimo de 20
sítios por município.

```python
# H3: origem do cadastro
razao_de_chances(mg, 'lote2019')            # 0,01  (taxa: 5,2% no lote x 87,7% fora)

# H1: o lote de 2019 é analisado à parte, para que suas fichas enxutas não confundam os efeitos
lote = mg[mg['lote2019']]
fora = mg[~mg['lote2019']]
razao_de_chances(lote, 'periodo_ok')        # 3.499,73 (98,0% x 0,9%): associação quase completa
razao_de_chances(lote, 'poligono')          # 2,27 (9,1% x 4,3%): associação fraca
```

**Avaliação (`hipoteses`).** No lugar da validação cruzada: (1) lote de 2019 analisado à parte; (2) H2 em MG inteira **e**
dentro de cada município; (3) dois critérios de município comparados (nome na ficha x junção espacial).

```python
# H2: a associação com a altitude some dentro do mesmo município? Fonte: código próprio (groupby do pandas)
fora = fora[fora['altitude_m'].notna()]                           # só sítios com altitude
print('MG inteira:', razao_de_chances(fora, 'alto'))              # 1,18: quase sem associação

linhas = []
for nome, grupo in fora.groupby('municipio'):
    if len(grupo) >= 20 and grupo['alto'].nunique() == 2:         # pelo menos 20 sítios, altos e baixos
        linhas.append({'municipio': nome, 'sitios': len(grupo),
                       'razao_de_chances': razao_de_chances(grupo, 'alto')})
h2 = pd.DataFrame(linhas).sort_values('razao_de_chances')
# 12 municípios, de 0,05 (Alvorada de Minas) a 17 (Diamantina): vai para os dois lados
```

```python
# Verificação por junção espacial com a malha do IBGE 2025.
# Fonte: ebook, Sessão 0, "Geocodificação" (points_from_xy)
# https://ftl-brazil-2026.github.io/ebook/fundamentals_gis_rs/week0/space_tech_ecossystem.html#geocodificação
validos = mg[mg['coord_ok']]                                      # 2.633 sítios com coordenada válida
gdf = gpd.GeoDataFrame(validos, geometry=gpd.points_from_xy(validos['lon'], validos['lat']), crs='EPSG:4326')
muni = gpd.read_file(PASTA + '/MG_Municipios_2025.shp')
muni = muni.rename(columns={'CD_MUN': 'code_muni', 'NM_MUN': 'name_muni'})
sitios_mun = muni[['code_muni', 'name_muni', 'geometry']].sjoin(gdf.to_crs(muni.crs), how="inner", predicate="intersects")
sitios_mun = sitios_mun.drop_duplicates(subset='id')              # ponto na divisa conta uma vez só
# resultado próximo ao critério da ficha (Diamantina: 29,5% x 28,3%)
```

**Dados do site sem coordenadas (`dados_webgis`)**

```python
# Cada sítio vai para o município ESCRITO NA FICHA do IPHAN, sem usar coordenadas.
# Fonte: código próprio (unicodedata é do Python; merge como no ebook, Sessão 0)
def simplificar(texto):
    # tira acentos, apóstrofos e hífens e deixa minúsculo, para comparar nomes
    texto = unicodedata.normalize('NFKD', str(texto)).encode('ascii', 'ignore').decode()
    return texto.lower().replace("'", '').replace('-', ' ').strip()

muni['chave'] = muni['nome_ibge'].map(simplificar)
mg['chave'] = mg['municipio'].map(simplificar)
mg = mg.merge(muni[['chave', 'code']], on='chave', how='left')    # 0 sítios sem município

# Regiões imediatas e intermediárias = municípios juntados (escalas do mapa conforme o zoom)
# Fonte: ebook, "Análise Espacial de Dados Vetoriais", seção "União e Dissolve"
# https://ftl-brazil-2026.github.io/ebook/fundamentals_gis_rs/week1/spatial_analysis_of_vectors.html#união-e-dissolve
imediatas = muni.drop(columns='code').dissolve(by='rgi').reset_index()

# Exportar GeoJSON com bordas simplificadas: gis-python-basics, python_gis_1.ipynb, seção 1.7 (célula 39)
gdf.to_file(f'{DADOS}/{nome}.geojson', driver='GeoJSON', COORDINATE_PRECISION=3)
```

| Etapa | Função | Fonte no material do curso |
|---|---|---|
| Baixar / ler dados | `git clone`, `pd.read_parquet` | Ebook, Sessão 0; Ebook, Machine Learning |
| Limite de MG | `gpd.read_file` | gis-python-basics, `python_gis_2.ipynb` |
| Altitude | `pystac_client`, `rasterio.open` | Ebook, DEM; aula de 08/09 |
| Junção espacial | `points_from_xy`, `sjoin` | Ebook, Sessão 0, Geocodificação |
| Agregação e regiões | `groupby().agg()`, `dissolve` | Ebook, Análise espacial de vetores |
| Gráficos e mapa | `px.bar`, `folium.Map` | Ebook, Sessão 0 |
| Exportar GeoJSON | `to_file(driver="GeoJSON")` | gis-python-basics, `python_gis_1.ipynb`, seção 1.7 |
| Fora do material | `src.sample`, razão de chances, JS e CSS do site | rasterio; código próprio; assistente de IA |

## Fontes de dados

- **IPHAN/SICG** (primária): cadastro de sítios, dados de uso público (NUP 72020.002963/2022-34), compilado por vgeorge em
  [iphan-sicg-br](https://github.com/vgeorge/iphan-sicg-br) (`data/sites.parquet`, commit `10d0393`, 30/06/2026). Só o
  arquivo de dados é reutilizado.
- **Copernicus DEM GLO-30** (30 m), coleção `cop-dem-glo-30-dged-cog`, via STAC do Copernicus Data Space.
- **IBGE**: Malhas Territoriais 2025 e [API de Localidades](https://servicodados.ibge.gov.br/api/docs/localidades) (regiões).

## Lacunas conhecidas

- A origem do lote de 10/05/2019 (migração do CNSA) é hipótese.
- A razão de chances mostra associações bivariadas, não causas.
- O cadastro reflete o esforço de pesquisa, sobretudo a arqueologia de contrato, e não todos os sítios existentes.
- "Registro formal" depende da versão dos dados (30/06/2026) e pode mudar com a atualização do SICG.

**Trabalhos futuros:** confirmar a origem do lote junto ao IPHAN, medir o viés de pesquisa (rodovias, ferrovias,
mineração, rios, MapBiomas) e, depois, aplicar aprendizado de máquina para potencial arqueológico e risco de perda.

## Uso de inteligência artificial

O código Python, baseado no ebook e no repositório gis-python-basics apresentados no bootcamp, foi redigido e depurado
pontualmente com auxílio do assistente **Claude Opus 5.5 (Anthropic)**, que também desenvolveu o JavaScript e o CSS do site.
A execução, a conferência dos resultados e as decisões metodológicas foram completamente da autora.

## Referências

Fonseca Jr., J. A. A. (2018). Padrões de distribuição espacial e modelos preditivos: os sítios arqueológicos no baixo curso
dos rios Nhamundá e Trombetas. *Boletim do Museu Paraense Emílio Goeldi. Ciências Humanas, 13*(2), 353–376.
https://doi.org/10.1590/1981.81222018000200006

Hissa, S. B. V., & Isnardis, A. (2022). Panorama de sítios arqueológicos pré-coloniais em Minas Gerais: mapeamento em
Sistema de Informação Geográfica e métricas básicas. *Boletim do Museu Paraense Emílio Goeldi. Ciências Humanas, 17*(3),
Artigo e20210103. https://doi.org/10.1590/2178-2547-BGOELDI-2021-0103

Merencio, F. T. (2020). A modelagem preditiva na arqueologia: um olhar crítico a partir do estudo de caso no território
Xetá. *Cadernos do LEPAARQ, 17*(33), 25–45. https://doi.org/10.15210/lepaarq.v17i33.18011

vgeorge. (2026). *iphan-sicg-br* [Conjunto de dados e código-fonte; commit 10d0393]. GitHub.
https://github.com/vgeorge/iphan-sicg-br

## Licenças

Código sob licença MIT. Os dados seguem as condições das fontes: IPHAN/SICG (uso público), Copernicus DEM (© DLR e Airbus,
programa Copernicus da União Europeia) e IBGE. O `sites.parquet` do iphan-sicg-br também traz campos do OpenStreetMap
(licença ODbL); este projeto não usa nem redistribui esses campos.

**Como citar:** Raymundo, M. (2026). *Registro formal de sítios arqueológicos em Minas Gerais — IPHAN* [Projeto final, FTL
Brasil Space Tech Bootcamp]. GitHub. https://github.com/melissafraym/registro-formal-sitios-arqueologicos-mg

*O mapa agrega os dados por município de propósito: o cadastro serve para proteger, não para expor.*
