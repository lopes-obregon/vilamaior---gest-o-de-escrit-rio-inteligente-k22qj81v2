import { useState, useRef, useEffect, useCallback } from 'react'
=======
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold">
                Ô
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-800">Conversas</h2>
                <p className="text-[11px] text-slate-500">Histórico de atendimento</p>
              </div>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 text-teal-700 border-teal-200 hover:bg-teal-50"
                  onClick={startNewConversation}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Nova conversa</TooltipContent>
            </Tooltip>
          </div>

          <div className="p-3">
            <Button
              onClick={startNewConversation}
              className="w-full bg-teal-600 hover:bg-teal-700 text-white justify-start gap-2 text-xs h-9 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Nova conversa
            </Button>
          </div>

          <ScrollArea className="flex-1 px-3">
            <div className="space-y-1 pb-4">
              {conversations.length === 0 ? (
                <div className="text-center text-xs text-slate-400 py-8 px-2">
                  Nenhuma conversa anterior encontrada.
                </div>
              ) : (
                conversations.map((conv) => {
                  const isSelected = conv.id === conversationId
                  const title = conv.title || 'Atendimento Ô Vila!'
                  return (
                    <button
                      key={conv.id}
                      onClick={() => selectConversation(conv)}
                      className={`w-full text-left p-2.5 rounded-lg text-xs transition-colors flex items-start gap-2.5 ${
                        isSelected
                          ? 'bg-teal-50 text-teal-900 font-medium border border-teal-200'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-teal-600" />
                      <div className="truncate flex-1">
                        <div className="truncate">{title}</div>
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          {conv?.updated ? formatBRDate(conv.updated) : '—'}
                        </span>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </ScrollArea>

          <div className="p-3 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-500">
            <p className="font-medium text-slate-700">Vilamaior Contabilidade</p>
            <p className="truncate">Sócio: {user?.name || 'Administrador'}</p>
          </div>
        </aside>
      )}

      {/* Conteúdo Central */}
      <div className="flex-1 flex flex-col bg-slate-50 min-w-0">
        {/* Top Header com Seletor de Abas (Conversa vs Conhecimento) */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-teal-700 to-teal-500 text-white flex items-center justify-center shadow-sm font-bold text-lg shrink-0">
              Ô
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-semibold text-slate-900 truncate text-base">Ô Vila!</h1>
                <Badge className="bg-teal-100 text-teal-800 border-teal-200 text-[10px] hover:bg-teal-100 hidden sm:inline-flex">
                  Secretário Virtual & Especialista MEI / Agro / Frota
                </Badge>
              </div>
              <p className="text-xs text-slate-500 truncate">
                Vilamaior Organização Contábil & Assessoria Contábil LT
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Abas Integradas: Chat e Base de Conhecimento */}
            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as 'chat' | 'knowledge' | 'sources')}
              className="w-auto"
            >
              <TabsList className="bg-slate-100 p-1 h-9">
                <TabsTrigger
                  value="chat"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>Conversa</span>
                </TabsTrigger>
                <TabsTrigger
                  value="knowledge"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Base de Conhecimento</span>
                </TabsTrigger>
                {isManager && (
                  <TabsTrigger
                    value="sources"
                    className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Fontes de Aprendizado</span>
                  </TabsTrigger>
                )}
              </TabsList>
            </Tabs>

            {/* Ações contextuais de acordo com a aba */}
            {activeTab === 'chat' && (
              <>
                {isManager && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTeachDialogOpen(true)}
                    className="text-xs text-teal-700 border-teal-200 hover:bg-teal-50 gap-1.5 h-8 hidden md:flex"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Ensinar Ô Vila</span>
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={startNewConversation}
                  className="text-xs lg:hidden gap-1.5 h-8"
                >
                  <Plus className="w-3.5 h-3.5" /> Nova
                </Button>
              </>
            )}

            {activeTab === 'knowledge' && isManager && (
              <Button
                size="sm"
                onClick={openNewKbDialog}
                className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo Artigo</span>
              </Button>
            )}

            {activeTab === 'sources' && isManager && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSyncAllSources}
                  disabled={syncingAll}
                  className="text-xs border-teal-200 text-teal-700 hover:bg-teal-50 gap-1.5 h-8"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
                  <span>{syncingAll ? 'Sincronizando...' : 'Sincronizar Todas'}</span>
                </Button>
                <Button
                  size="sm"
                  onClick={openNewSourceDialog}
                  className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Fonte</span>
                </Button>
              </div>
            )}
          </div>
        </header>import { useState, useRef, useEffect, useCallback } from 'react'
=======
   import { useState, useRef, useEffect, useCallback } from 'react'
=======
=======
import { useState, useRef, useEffect, useCallback } from 'react'
=======
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold">
                Ô
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-800">Conversas</h2>
                <p className="text-[11px] text-slate-500">Histórico de atendimento</p>
              </div>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 text-teal-700 border-teal-200 hover:bg-teal-50"
                  onClick={startNewConversation}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Nova conversa</TooltipContent>
            </Tooltip>
          </div>

          <div className="p-3">
            <Button
              onClick={startNewConversation}
              className="w-full bg-teal-600 hover:bg-teal-700 text-white justify-start gap-2 text-xs h-9 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Nova conversa
            </Button>
          </div>

          <ScrollArea className="flex-1 px-3">
            <div className="space-y-1 pb-4">
              {conversations.length === 0 ? (
                <div className="text-center text-xs text-slate-400 py-8 px-2">
                  Nenhuma conversa anterior encontrada.
                </div>
              ) : (
                conversations.map((conv) => {
                  const isSelected = conv.id === conversationId
                  const title = conv.title || 'Atendimento Ô Vila!'
                  return (
                    <button
                      key={conv.id}
                      onClick={() => selectConversation(conv)}
                      className={`w-full text-left p-2.5 rounded-lg text-xs transition-colors flex items-start gap-2.5 ${
                        isSelected
                          ? 'bg-teal-50 text-teal-900 font-medium border border-teal-200'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-teal-600" />
                      <div className="truncate flex-1">
                        <div className="truncate">{title}</div>
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          {conv?.updated ? formatBRDate(conv.updated) : '—'}
                        </span>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </ScrollArea>

          <div className="p-3 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-500">
            <p className="font-medium text-slate-700">Vilamaior Contabilidade</p>
            <p className="truncate">Sócio: {user?.name || 'Administrador'}</p>
          </div>
        </aside>
      )}

      {/* Conteúdo Central */}
      <div className="flex-1 flex flex-col bg-slate-50 min-w-0">
        {/* Top Header com Seletor de Abas (Conversa vs Conhecimento) */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-teal-700 to-teal-500 text-white flex items-center justify-center shadow-sm font-bold text-lg shrink-0">
              Ô
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-semibold text-slate-900 truncate text-base">Ô Vila!</h1>
                <Badge className="bg-teal-100 text-teal-800 border-teal-200 text-[10px] hover:bg-teal-100 hidden sm:inline-flex">
                  Secretário Virtual & Especialista MEI / Agro / Frota
                </Badge>
              </div>
              <p className="text-xs text-slate-500 truncate">
                Vilamaior Organização Contábil & Assessoria Contábil LT
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Abas Integradas: Chat e Base de Conhecimento */}
            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as 'chat' | 'knowledge' | 'sources')}
              className="w-auto"
            >
              <TabsList className="bg-slate-100 p-1 h-9">
                <TabsTrigger
                  value="chat"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>Conversa</span>
                </TabsTrigger>
                <TabsTrigger
                  value="knowledge"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Base de Conhecimento</span>
                </TabsTrigger>
                {isManager && (
                  <TabsTrigger
                    value="sources"
                    className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Fontes de Aprendizado</span>
                  </TabsTrigger>
                )}
              </TabsList>
            </Tabs>

            {/* Ações contextuais de acordo com a aba */}
            {activeTab === 'chat' && (
              <>
                {isManager && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTeachDialogOpen(true)}
                    className="text-xs text-teal-700 border-teal-200 hover:bg-teal-50 gap-1.5 h-8 hidden md:flex"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Ensinar Ô Vila</span>
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={startNewConversation}
                  className="text-xs lg:hidden gap-1.5 h-8"
                >
                  <Plus className="w-3.5 h-3.5" /> Nova
                </Button>
              </>
            )}

            {activeTab === 'knowledge' && isManager && (
              <Button
                size="sm"
                onClick={openNewKbDialog}
                className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo Artigo</span>
              </Button>
            )}

            {activeTab === 'sources' && isManager && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSyncAllSources}
                  disabled={syncingAll}
                  className="text-xs border-teal-200 text-teal-700 hover:bg-teal-50 gap-1.5 h-8"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
                  <span>{syncingAll ? 'Sincronizando...' : 'Sincronizar Todas'}</span>
                </Button>
                <Button
                  size="sm"
                  onClick={openNewSourceDialog}
                  className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Fonte</span>
                </Button>
              </div>
            )}
          </div>
        </header>
=======
=======
import { useState, useRef, useEffect, useCallback } from 'react'
=======
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold">
                Ô
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-800">Conversas</h2>
                <p className="text-[11px] text-slate-500">Histórico de atendimento</p>
              </div>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 text-teal-700 border-teal-200 hover:bg-teal-50"
                  onClick={startNewConversation}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Nova conversa</TooltipContent>
            </Tooltip>
          </div>

          <div className="p-3">
            <Button
              onClick={startNewConversation}
              className="w-full bg-teal-600 hover:bg-teal-700 text-white justify-start gap-2 text-xs h-9 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Nova conversa
            </Button>
          </div>

          <ScrollArea className="flex-1 px-3">
            <div className="space-y-1 pb-4">
              {conversations.length === 0 ? (
                <div className="text-center text-xs text-slate-400 py-8 px-2">
                  Nenhuma conversa anterior encontrada.
                </div>
              ) : (
                conversations.map((conv) => {
                  const isSelected = conv.id === conversationId
                  const title = conv.title || 'Atendimento Ô Vila!'
                  return (
                    <button
                      key={conv.id}
                      onClick={() => selectConversation(conv)}
                      className={`w-full text-left p-2.5 rounded-lg text-xs transition-colors flex items-start gap-2.5 ${
                        isSelected
                          ? 'bg-teal-50 text-teal-900 font-medium border border-teal-200'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-teal-600" />
                      <div className="truncate flex-1">
                        <div className="truncate">{title}</div>
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          {conv?.updated ? formatBRDate(conv.updated) : '—'}
                        </span>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </ScrollArea>

          <div className="p-3 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-500">
            <p className="font-medium text-slate-700">Vilamaior Contabilidade</p>
            <p className="truncate">Sócio: {user?.name || 'Administrador'}</p>
          </div>
        </aside>
      )}

      {/* Conteúdo Central */}
      <div className="flex-1 flex flex-col bg-slate-50 min-w-0">
        {/* Top Header com Seletor de Abas (Conversa vs Conhecimento) */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-teal-700 to-teal-500 text-white flex items-center justify-center shadow-sm font-bold text-lg shrink-0">
              Ô
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-semibold text-slate-900 truncate text-base">Ô Vila!</h1>
                <Badge className="bg-teal-100 text-teal-800 border-teal-200 text-[10px] hover:bg-teal-100 hidden sm:inline-flex">
                  Secretário Virtual & Especialista MEI / Agro / Frota
                </Badge>
              </div>
              <p className="text-xs text-slate-500 truncate">
                Vilamaior Organização Contábil & Assessoria Contábil LT
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Abas Integradas: Chat e Base de Conhecimento */}
            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as 'chat' | 'knowledge' | 'sources')}
              className="w-auto"
            >
              <TabsList className="bg-slate-100 p-1 h-9">
                <TabsTrigger
                  value="chat"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>Conversa</span>
                </TabsTrigger>
                <TabsTrigger
                  value="knowledge"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Base de Conhecimento</span>
                </TabsTrigger>
                {isManager && (
                  <TabsTrigger
                    value="sources"
                    className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Fontes de Aprendizado</span>
                  </TabsTrigger>
                )}
              </TabsList>
            </Tabs>

            {/* Ações contextuais de acordo com a aba */}
            {activeTab === 'chat' && (
              <>
                {isManager && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTeachDialogOpen(true)}
                    className="text-xs text-teal-700 border-teal-200 hover:bg-teal-50 gap-1.5 h-8 hidden md:flex"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Ensinar Ô Vila</span>
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={startNewConversation}
                  className="text-xs lg:hidden gap-1.5 h-8"
                >
                  <Plus className="w-3.5 h-3.5" /> Nova
                </Button>
              </>
            )}

            {activeTab === 'knowledge' && isManager && (
              <Button
                size="sm"
                onClick={openNewKbDialog}
                className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo Artigo</span>
              </Button>
            )}

            {activeTab === 'sources' && isManager && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSyncAllSources}
                  disabled={syncingAll}
                  className="text-xs border-teal-200 text-teal-700 hover:bg-teal-50 gap-1.5 h-8"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
                  <span>{syncingAll ? 'Sincronizando...' : 'Sincronizar Todas'}</span>
                </Button>
                <Button
                  size="sm"
                  onClick={openNewSourceDialog}
                  className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Fonte</span>
                </Button>
              </div>
            )}
          </div>
        </header>import { useState, useRef, useEffect, useCallback } from 'react'
=======
import { useState, useRef, useEffect, useCallback } from 'react'
=======
=======
import { useState, useRef, useEffect, useCallback } from 'react'
=======
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold">
                Ô
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-800">Conversas</h2>
                <p className="text-[11px] text-slate-500">Histórico de atendimento</p>
              </div>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 text-teal-700 border-teal-200 hover:bg-teal-50"
                  onClick={startNewConversation}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Nova conversa</TooltipContent>
            </Tooltip>
          </div>

          <div className="p-3">
            <Button
              onClick={startNewConversation}
              className="w-full bg-teal-600 hover:bg-teal-700 text-white justify-start gap-2 text-xs h-9 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Nova conversa
            </Button>
          </div>

          <ScrollArea className="flex-1 px-3">
            <div className="space-y-1 pb-4">
              {conversations.length === 0 ? (
                <div className="text-center text-xs text-slate-400 py-8 px-2">
                  Nenhuma conversa anterior encontrada.
                </div>
              ) : (
                conversations.map((conv) => {
                  const isSelected = conv.id === conversationId
                  const title = conv.title || 'Atendimento Ô Vila!'
                  return (
                    <button
                      key={conv.id}
                      onClick={() => selectConversation(conv)}
                      className={`w-full text-left p-2.5 rounded-lg text-xs transition-colors flex items-start gap-2.5 ${
                        isSelected
                          ? 'bg-teal-50 text-teal-900 font-medium border border-teal-200'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-teal-600" />
                      <div className="truncate flex-1">
                        <div className="truncate">{title}</div>
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          {conv?.updated ? formatBRDate(conv.updated) : '—'}
                        </span>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </ScrollArea>

          <div className="p-3 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-500">
            <p className="font-medium text-slate-700">Vilamaior Contabilidade</p>
            <p className="truncate">Sócio: {user?.name || 'Administrador'}</p>
          </div>
        </aside>
      )}

      {/* Conteúdo Central */}
      <div className="flex-1 flex flex-col bg-slate-50 min-w-0">
        {/* Top Header com Seletor de Abas (Conversa vs Conhecimento) */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-teal-700 to-teal-500 text-white flex items-center justify-center shadow-sm font-bold text-lg shrink-0">
              Ô
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-semibold text-slate-900 truncate text-base">Ô Vila!</h1>
                <Badge className="bg-teal-100 text-teal-800 border-teal-200 text-[10px] hover:bg-teal-100 hidden sm:inline-flex">
                  Secretário Virtual & Especialista MEI / Agro / Frota
                </Badge>
              </div>
              <p className="text-xs text-slate-500 truncate">
                Vilamaior Organização Contábil & Assessoria Contábil LT
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Abas Integradas: Chat e Base de Conhecimento */}
            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as 'chat' | 'knowledge' | 'sources')}
              className="w-auto"
            >
              <TabsList className="bg-slate-100 p-1 h-9">
                <TabsTrigger
                  value="chat"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>Conversa</span>
                </TabsTrigger>
                <TabsTrigger
                  value="knowledge"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Base de Conhecimento</span>
                </TabsTrigger>
                {isManager && (
                  <TabsTrigger
                    value="sources"
                    className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Fontes de Aprendizado</span>
                  </TabsTrigger>
                )}
              </TabsList>
            </Tabs>

            {/* Ações contextuais de acordo com a aba */}
            {activeTab === 'chat' && (
              <>
                {isManager && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTeachDialogOpen(true)}
                    className="text-xs text-teal-700 border-teal-200 hover:bg-teal-50 gap-1.5 h-8 hidden md:flex"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Ensinar Ô Vila</span>
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={startNewConversation}
                  className="text-xs lg:hidden gap-1.5 h-8"
                >
                  <Plus className="w-3.5 h-3.5" /> Nova
                </Button>
              </>
            )}

            {activeTab === 'knowledge' && isManager && (
              <Button
                size="sm"
                onClick={openNewKbDialog}
                className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo Artigo</span>
              </Button>
            )}

            {activeTab === 'sources' && isManager && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSyncAllSources}
                  disabled={syncingAll}
                  className="text-xs border-teal-200 text-teal-700 hover:bg-teal-50 gap-1.5 h-8"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
                  <span>{syncingAll ? 'Sincronizando...' : 'Sincronizar Todas'}</span>
                </Button>
                <Button
                  size="sm"
                  onClick={openNewSourceDialog}
                  className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Fonte</span>
                </Button>
              </div>
            )}
          </div>
        </header>import { useState, useRef, useEffect, useCallback } from 'react'
import {
  Bot,
  User,
  Send,
  Plus,
  MessageSquare,
  Sparkles,
  TrendingUp,
  FileCheck,
  Truck,
  Tractor,
  Loader2,
  RefreshCw,
  Wrench,
  Printer,
  FileSpreadsheet,
  AlertCircle,
  Lightbulb,
  BookOpen,
  Search,
  Edit2,
  Trash2,
  GraduationCap,
  HelpCircle,
  FileText,
  Tag,
  CheckCircle2,
  Image as ImageIcon,
  Mic,
  MicOff,
  Link as LinkIcon,
  ExternalLink,
  Globe,
  Radio,
  Calendar,
  X,
  Play,
  Square,
  Download,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useAuth } from '@/hooks/use-auth'
import { useToast } from '@/hooks/use-toast'
import { oVilaAgentService, type AgentConversation } from '@/services/agent'
import { api } from '@/services/api'
import type { DisplayMessage } from '@/lib/skipAi'
import {
  extractVilaReport,
  cleanMessageContent,
  downloadVilaReportPdf,
  printVilaReport,
  type VilaReportData,
} from '@/lib/vila-report'
import { MarkdownRenderer } from '@/components/markdown-renderer'
import { formatBRDate } from '@/lib/date-utils'
import { ErrorBoundary } from '@/components/error-boundary'

const SUGGESTIONS = [
  {
    icon: Globe,
    label: 'Prazos de Obrigações Acessórias',
    prompt:
      'Prazos de obrigações acessórias deste mês (com fontes oficiais: Receita Federal, Portal do Empreendedor, SEFAZ e CFC)',
  },
  {
    icon: Radio,
    label: 'Social Listening: Dores do Agronegócio',
    prompt:
      'Mapear dores de empresários do agronegócio nas redes sociais e portais públicos, gerando relatório de oportunidades comerciais para o escritório',
  },
  {
    icon: RefreshCw,
    label: 'Mudanças no Simples Nacional',
    prompt:
      'Analisar mudanças recentes no Simples Nacional citando as fontes oficiais e tabelas de alíquotas atualizadas',
  },
  {
    icon: HelpCircle,
    label: 'Consultoria MEI e Regras',
    prompt:
      'Quais são os limites atuais de faturamento do MEI, regras de emissão de NFS-e e o valor das guias DAS mensais?',
  },
  {
    icon: Printer,
    label: 'Relatório Financeiro em PDF',
    prompt:
      'Gere um relatório financeiro do mês para exportar em PDF com receitas, faturas em aberto e despesas.',
  },
  {
    icon: Tractor,
    label: 'Produtor Rural e Fazendas',
    prompt:
      'Por onde começo o atendimento, cadastro e documentos necessários para fazer o contrato de prestação de serviço de um produtor rural / fazenda?',
  },
  {
    icon: Truck,
    label: 'Transportadora de Cargas',
    prompt:
      'O que uma empresa transportadora precisa apresentar para contratar o escritório contábil e quais exigências burocráticas (ANTT, CTe, sindicatos) devemos mapear?',
  },
  {
    icon: Calendar,
    label: 'Compromissos Desta Semana',
    prompt:
      'Quais são os meus compromissos agendados para esta semana na agenda (incluindo reuniões sincronizadas com o Google Calendar)?',
  },
  {
    icon: Calendar,
    label: 'Agendar Reunião com Cliente',
    prompt:
      'Agende uma reunião de alinhamento contábil para amanhã às 14h com duração de 1 hora e sincronize com o Google Calendar.',
  },
  {
    icon: TrendingUp,
    label: 'Onde estou perdendo dinheiro?',
    prompt:
      'Analise onde estou perdendo dinheiro ou deixando de receber: faturas em aberto/vencidas e inadimplência.',
  },
]

export default function AssistenteVila() {
  const { user } = useAuth()
  const { toast } = useToast()

  const [activeTab, setActiveTab] = useState<'chat' | 'knowledge' | 'sources'>('chat')

  // Estado do Chat
  const [messages, setMessages] = useState<DisplayMessage[]>([])
  const [input, setInput] = useState('')
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [conversations, setConversations] = useState<AgentConversation[]>([])
  const [loading, setLoading] = useState(false)
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [activeToolName, setActiveToolName] = useState<string | null>(null)
  const [downloadingReportId, setDownloadingReportId] = useState<string | null>(null)
  const [printingMessageId, setPrintingMessageId] = useState<string | null>(null)

  // Anexos do Chat (Imagens e Áudio)
  const [selectedImage, setSelectedImage] = useState<{
    file: File
    previewUrl: string
    base64: string
    mimeType: string
  } | null>(null)
  const [selectedAudio, setSelectedAudio] = useState<{
    file?: File
    name: string
    base64: string
    mimeType: string
    url?: string
  } | null>(null)
  const [isRecording, setIsRecording] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const recordingTimerRef = useRef<any>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const audioInputRef = useRef<HTMLInputElement>(null)

  // Estado da Base de Conhecimento
  const [kbItems, setKbItems] = useState<any[]>([])
  const [kbLoading, setKbLoading] = useState(false)
  const [kbFilterCategory, setKbFilterCategory] = useState<string>('todas')
  const [kbSearch, setKbSearch] = useState<string>('')
  const [kbDialogOpen, setKbDialogOpen] = useState(false)
  const [editingKbItem, setEditingKbItem] = useState<any | null>(null)
  const [kbForm, setKbForm] = useState({
    title: '',
    content: '',
    category: 'geral',
    tags: '',
    source_url: '',
    last_reviewed_at: '',
  })
  const [urlFetchInput, setUrlFetchInput] = useState('')
  const [fetchingUrl, setFetchingUrl] = useState(false)

  // Estado das Fontes de Aprendizado (learning_sources)
  const [sources, setSources] = useState<any[]>([])
  const [sourcesLoading, setSourcesLoading] = useState(false)
  const [sourceDialogOpen, setSourceDialogOpen] = useState(false)
  const [editingSource, setEditingSource] = useState<any | null>(null)
  const [sourceForm, setSourceForm] = useState<{
    title: string
    type: 'site' | 'curso' | 'plataforma'
    url: string
    description: string
    access_key: string
    is_active: boolean
  }>({
    title: '',
    type: 'site',
    url: '',
    description: '',
    access_key: '',
    is_active: true,
  })
  const [syncingSourceId, setSyncingSourceId] = useState<string | null>(null)
  const [syncingAll, setSyncingAll] = useState(false)

  // Diálogo para Ensinar Ô Vila diretamente
  const [teachDialogOpen, setTeachDialogOpen] = useState(false)
  const [teachPrompt, setTeachPrompt] = useState('')
  const [teachCategory, setTeachCategory] = useState('geral')

  const abortControllerRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const isManager = ['admin', 'contador', 'assistente', 'employee', 'staff'].includes(
    user?.role || '',
  )

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    if (activeTab === 'chat') {
      scrollToBottom()
    }
  }, [messages, activeToolName, scrollToBottom, activeTab])

  const loadConversations = useCallback(async () => {
    try {
      const list = await oVilaAgentService.listConversations(20)
      setConversations(list)
    } catch {
      // Silencioso
    }
  }, [])

  const loadKnowledgeBase = useCallback(async () => {
    try {
      setKbLoading(true)
      const data = await api.getKB({
        category: kbFilterCategory,
        search: kbSearch,
      })
      setKbItems(data)
    } catch (err: any) {
      toast({
        title: 'Erro ao carregar base de conhecimento',
        description: err.message || 'Falha ao buscar registros.',
        variant: 'destructive',
      })
    } finally {
      setKbLoading(false)
    }
  }, [kbFilterCategory, kbSearch, toast])

  useEffect(() => {
    loadConversations()
  }, [loadConversations])

  useEffect(() => {
    if (activeTab === 'knowledge') {
      loadKnowledgeBase()
    } else if (activeTab === 'sources') {
      loadLearningSources()
    }
  }, [activeTab, loadKnowledgeBase])

  const loadLearningSources = useCallback(async () => {
    try {
      setSourcesLoading(true)
      const data = await api.getLearningSources()
      setSources(data)
    } catch (err: any) {
      toast({
        title: 'Erro ao carregar fontes de aprendizado',
        description: err.message || 'Falha ao buscar plataformas cadastradas.',
        variant: 'destructive',
      })
    } finally {
      setSourcesLoading(false)
    }
  }, [toast])

  useEffect(() => {
    if (activeTab === 'sources') {
      loadLearningSources()
    }
  }, [activeTab, loadLearningSources])

  const startNewConversation = () => {
    if (loading && abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    setConversationId(null)
    setMessages([])
    setInput('')
    setActiveToolName(null)
    setLoading(false)
  }

  const selectConversation = async (conv: AgentConversation) => {
    if (conv.id === conversationId || loading) return
    try {
      setLoadingHistory(true)
      setConversationId(conv.id)
      const history = await oVilaAgentService.listMessages(conv.id)
      setMessages(history)
      setActiveToolName(null)
    } catch (err: any) {
      toast({
        title: 'Erro ao carregar conversa',
        description: err.message || 'Não foi possível carregar o histórico.',
        variant: 'destructive',
      })
    } finally {
      setLoadingHistory(false)
    }
  }

  // Manipuladores de Upload de Imagem
  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      toast({
        title: 'Formato inválido',
        description: 'Por favor, selecione uma imagem (PNG, JPG, WEBP).',
        variant: 'destructive',
      })
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      toast({
        title: 'Arquivo muito grande',
        description: 'A imagem deve ter no máximo 10 MB.',
        variant: 'destructive',
      })
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result as string
      const base64 = result.split(',')[1] || ''
      setSelectedImage({
        file,
        previewUrl: URL.createObjectURL(file),
        base64,
        mimeType: file.type || 'image/jpeg',
      })
    }
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  // Manipuladores de Upload de Áudio
  const handleAudioFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result as string
      const base64 = result.split(',')[1] || ''
      setSelectedAudio({
        file,
        name: file.name,
        base64,
        mimeType: file.type || 'audio/m4a',
        url: URL.createObjectURL(file),
      })
    }
    reader.readAsDataURL(file)
    e.target.value = ''
  }

  // Gravação de Microfone via MediaRecorder com checagem segura de ambiente e APIs
  const isAudioRecordingSupported = () => {
    return (
      typeof window !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      !!navigator?.mediaDevices?.getUserMedia &&
      !!window.MediaRecorder
    )
  }

  const startRecording = async () => {
    try {
      if (!isAudioRecordingSupported()) {
        toast({
          title: 'Microfone não suportado',
          description: 'Seu navegador não oferece suporte para gravação de áudio direta.',
          variant: 'destructive',
        })
        return
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const isTypeSupported =
        typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
          ? (type: string) => MediaRecorder.isTypeSupported(type)
          : () => false

      const mimeType = isTypeSupported('audio/webm')
        ? 'audio/webm'
        : isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : 'audio/ogg'

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      mediaRecorderRef.current = recorder
      audioChunksRef.current = []

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data)
        }
      }

      recorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType })
        const reader = new FileReader()
        reader.onloadend = () => {
          const result = reader.result as string
          const base64 = result.split(',')[1] || ''
          setSelectedAudio({
            name: `Gravacao_${new Date().toLocaleTimeString('pt-BR')}.${mimeType.includes('webm') ? 'webm' : 'mp3'}`,
            base64,
            mimeType,
            url: URL.createObjectURL(audioBlob),
          })
        }
        reader.readAsDataURL(audioBlob)

        // Stop all tracks
        stream.getTracks().forEach((track) => track.stop())
        setIsRecording(false)
        clearInterval(recordingTimerRef.current)
        setRecordingSeconds(0)
      }

      recorder.start(250)
      setIsRecording(true)
      setRecordingSeconds(0)
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1)
      }, 1000)
    } catch (err: any) {
      toast({
        title: 'Permissão de microfone negada',
        description: 'Permita o acesso ao microfone no navegador para gravar áudios.',
        variant: 'destructive',
      })
    }
  }

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop()
    }
  }

  const cancelRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop()
      setSelectedAudio(null)
    }
    setIsRecording(false)
    clearInterval(recordingTimerRef.current)
    setRecordingSeconds(0)
  }

  const handleSend = async (customPrompt?: string) => {
    const text = (customPrompt || input).trim()
    const currentImage = selectedImage
    const currentAudio = selectedAudio

    if (!text && !currentImage && !currentAudio) return
    if (loading) return

    const userMessageId = `u-${Date.now()}`
    const botMessageId = `b-${Date.now()}`

    let userContent = text
    if (currentImage && !text) {
      userContent = '📷 [Imagem anexada para análise]'
    } else if (currentImage && text) {
      userContent = `📷 [Imagem anexada] ${text}`
    } else if (currentAudio && !text) {
      userContent = `🎙️ [Áudio enviado: ${currentAudio.name}]`
    } else if (currentAudio && text) {
      userContent = `🎙️ [Áudio: ${currentAudio.name}] ${text}`
    }

    const userMsg: DisplayMessage = {
      id: userMessageId,
      role: 'user',
      content: userContent,
      created: new Date().toISOString(),
    }

    const placeholderBotMsg: DisplayMessage = {
      id: botMessageId,
      role: 'assistant',
      content: '',
      created: new Date().toISOString(),
    }

    setMessages((prev) => [...prev, userMsg, placeholderBotMsg])
    setInput('')
    setSelectedImage(null)
    setSelectedAudio(null)
    setLoading(true)
    setActiveToolName(null)

    const controller = new AbortController()
    abortControllerRef.current = controller

    try {
      const result = await oVilaAgentService.sendMessage({
        message: text,
        conversationId,
        imageBase64: currentImage?.base64,
        imageMimeType: currentImage?.mimeType,
        audioBase64: currentAudio?.base64,
        audioMimeType: currentAudio?.mimeType,
        signal: controller.signal,
        onChunk: (_delta, full) => {
          setActiveToolName(null)
          setMessages((prev) =>
            prev.map((msg) => (msg.id === botMessageId ? { ...msg, content: full } : msg)),
          )
        },
        onToolCallStart: (tool) => {
          const readableNames: Record<string, string> = {
            knowledge_base: 'Pesquisando na Base de Conhecimento...',
            users: 'Consultando clientes e contatos...',
            contracts: 'Consultando contratos...',
            services: 'Consultando catálogo de serviços...',
            transactions: 'Consultando movimentações financeiras...',
            invoices: 'Verificando faturas do escritório...',
            tasks: 'Consultando tarefas e prazos...',
            office_settings: 'Verificando dados cadastrais do escritório...',
            documents: 'Consultando documentos...',
          }
          setActiveToolName(readableNames[tool.name] || `Consultando ${tool.name}...`)
        },
        onToolCallDone: () => {
          setActiveToolName(null)
        },
      })

      if (result.conversationId) {
        setConversationId(result.conversationId)
        loadConversations()
      }
    } catch (err: any) {
      if (err.name === 'AbortError') return
      const errorMessage = err.message || 'Ocorreu um erro ao comunicar com o agente Ô Vila!.'
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === botMessageId
            ? {
                ...msg,
                content:
                  msg.content ||
                  `⚠️ Desculpe, não consegui completar a resposta neste momento (${errorMessage}). Por favor, tente novamente.`,
              }
            : msg,
        ),
      )
      toast({
        title: 'Falha na resposta',
        description: errorMessage,
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
      setActiveToolName(null)
      abortControllerRef.current = null
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleDownloadPdf = async (msgId: string, reportData: VilaReportData) => {
    try {
      setDownloadingReportId(msgId)
      const filename = await downloadVilaReportPdf(reportData)
      toast({
        title: 'Relatório PDF gerado!',
        description: `O arquivo ${filename} foi baixado com sucesso no formato A4 timbrado.`,
      })
    } catch (err: any) {
      toast({
        title: 'Erro ao gerar PDF',
        description:
          err.message ||
          'Não foi possível converter o relatório para PDF. Você pode usar a opção Imprimir como alternativa.',
        variant: 'destructive',
      })
    } finally {
      setDownloadingReportId(null)
    }
  }

  const handlePrintReport = async (msgId: string, reportData: VilaReportData) => {
    try {
      setPrintingMessageId(msgId)
      await printVilaReport(reportData)
      toast({
        title: 'Relatório pronto para impressão',
        description: 'A janela de impressão foi aberta em formato A4 timbrado Vilamaior.',
      })
    } catch (err: any) {
      toast({
        title: 'Erro ao imprimir relatório',
        description: err.message || 'Falha ao processar o relatório.',
        variant: 'destructive',
      })
    } finally {
      setPrintingMessageId(null)
    }
  }

  // Ações de Gestão de Conhecimento
  const safeDateSlice = (val?: any): string => {
    if (!val) return new Date().toISOString().slice(0, 10)
    try {
      const s = String(val).trim()
      if (s.length >= 10) return s.slice(0, 10)
      const d = new Date(s)
      return isNaN(d.getTime()) ? new Date().toISOString().slice(0, 10) : d.toISOString().slice(0, 10)
    } catch {
      return new Date().toISOString().slice(0, 10)
    }
  }

  const openNewKbDialog = () => {
    setEditingKbItem(null)
    setKbForm({
      title: '',
      content: '',
      category: 'geral',
      tags: '',
      source_url: '',
      last_reviewed_at: safeDateSlice(),
    })
    setUrlFetchInput('')
    setKbDialogOpen(true)
  }

  const openEditKbDialog = (item: any) => {
    setEditingKbItem(item)
    setKbForm({
      title: item?.title || '',
      content: item?.content || '',
      category: item?.category || 'geral',
      tags: item?.tags || '',
      source_url: item?.source_url || '',
      last_reviewed_at: safeDateSlice(item?.last_reviewed_at),
    })
    setUrlFetchInput(item?.source_url || '')
    setKbDialogOpen(true)
  }

  const handleSaveKb = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!kbForm.title.trim() || !kbForm.content.trim()) {
      toast({
        title: 'Campos obrigatórios',
        description: 'Preencha título e conteúdo.',
        variant: 'destructive',
      })
      return
    }
    if (!kbForm.tags.trim()) {
      toast({
        title: 'Tags obrigatórias',
        description: 'Informe pelo menos uma tag para facilitar a busca e curadoria.',
        variant: 'destructive',
      })
      return
    }

    try {
      const payload = {
        ...kbForm,
        last_reviewed_at: kbForm.last_reviewed_at
          ? `${kbForm.last_reviewed_at} 00:00:00.000Z`
          : new Date().toISOString(),
      }
      if (editingKbItem) {
        await api.updateKB(editingKbItem.id, payload)
        toast({
          title: 'Artigo atualizado',
          description: 'A Base de Conhecimento foi atualizada e re-indexada para o Ô Vila!.',
        })
      } else {
        await api.createKB(payload)
        toast({
          title: 'Conhecimento incorporado',
          description: 'Novo artigo adicionado à Base de Conhecimento do Ô Vila!.',
        })
      }
      setKbDialogOpen(false)
      loadKnowledgeBase()
    } catch (err: any) {
      toast({
        title: 'Erro ao salvar',
        description: err.message || 'Falha ao salvar na base de conhecimento.',
        variant: 'destructive',
      })
    }
  }

  const handleDeleteKb = async (id: string, title: string) => {
    if (!confirm(`Deseja realmente remover o artigo "${title}" da base de conhecimento?`)) return
    try {
      await api.deleteKB(id)
      toast({
        title: 'Artigo removido',
        description: 'O registro foi excluído da Base de Conhecimento.',
      })
      loadKnowledgeBase()
    } catch (err: any) {
      toast({
        title: 'Erro ao excluir',
        description: err.message || 'Falha ao remover registro.',
        variant: 'destructive',
      })
    }
  }

  // Ações de Fontes de Aprendizado
  const openNewSourceDialog = () => {
    setEditingSource(null)
    setSourceForm({
      title: '',
      type: 'site',
      url: '',
      description: '',
      access_key: '',
      is_active: true,
    })
    setSourceDialogOpen(true)
  }

  const openEditSourceDialog = (source: any) => {
    setEditingSource(source)
    setSourceForm({
      title: source.title || '',
      type: source.type || 'site',
      url: source.url || '',
      description: source.description || '',
      access_key: source.access_key || '',
      is_active: source.is_active ?? true,
    })
    setSourceDialogOpen(true)
  }

  const handleSaveSource = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!sourceForm.title.trim() || !sourceForm.url.trim()) {
      toast({
        title: 'Campos obrigatórios',
        description: 'Informe o título e o link/URL da fonte.',
        variant: 'destructive',
      })
      return
    }

    try {
      if (editingSource) {
        await api.updateLearningSource(editingSource.id, sourceForm)
        toast({
          title: 'Fonte atualizada',
          description: 'As alterações na fonte de aprendizado foram salvas.',
        })
      } else {
        await api.createLearningSource(sourceForm)
        toast({
          title: 'Fonte cadastrada',
          description: 'A nova fonte de aprendizado foi cadastrada para o Ô Vila!.',
        })
      }
      setSourceDialogOpen(false)
      loadLearningSources()
    } catch (err: any) {
      toast({
        title: 'Erro ao salvar fonte',
        description: err.message || 'Falha ao salvar fonte de aprendizado.',
        variant: 'destructive',
      })
    }
  }

  const handleDeleteSource = async (id: string, title: string) => {
    if (!confirm(`Deseja realmente excluir a fonte "${title}"?`)) return
    try {
      await api.deleteLearningSource(id)
      toast({
        title: 'Fonte excluída',
        description: 'A fonte foi removida com sucesso.',
      })
      loadLearningSources()
    } catch (err: any) {
      toast({
        title: 'Erro ao excluir fonte',
        description: err.message || 'Falha ao excluir fonte.',
        variant: 'destructive',
      })
    }
  }

  const handleSyncSingleSource = async (sourceId: string, title: string) => {
    try {
      setSyncingSourceId(sourceId)
      const res = await oVilaAgentService.syncLearningSources(sourceId)
      toast({
        title: 'Sincronização concluída',
        description: res.results?.[0]?.status || `A fonte "${title}" foi sincronizada.`,
      })
      loadLearningSources()
    } catch (err: any) {
      toast({
        title: 'Erro na sincronização',
        description: err.message || 'Não foi possível sincronizar o conteúdo da fonte.',
        variant: 'destructive',
      })
    } finally {
      setSyncingSourceId(null)
    }
  }

  const handleSyncAllSources = async () => {
    try {
      setSyncingAll(true)
      const res = await oVilaAgentService.syncLearningSources()
      toast({
        title: 'Sincronização em lote finalizada',
        description: res.message || 'Fontes ativas sincronizadas com sucesso.',
      })
      loadLearningSources()
    } catch (err: any) {
      toast({
        title: 'Erro na sincronização',
        description: err.message || 'Falha ao sincronizar fontes ativas.',
        variant: 'destructive',
      })
    } finally {
      setSyncingAll(false)
    }
  }

  const handleFetchUrlToKb = async () => {
    const url = urlFetchInput.trim()
    if (!url) {
      toast({
        title: 'Informe um link',
        description: 'Digite ou cole uma URL válida para buscar o conteúdo.',
        variant: 'destructive',
      })
      return
    }

    try {
      setFetchingUrl(true)
      const extracted = await oVilaAgentService.fetchUrlContent(url)
      setKbForm({
        title: extracted.title || kbForm.title,
        content: extracted.content || kbForm.content,
        category: extracted.category || kbForm.category || 'geral',
        tags: 'importado_link,web',
        source_url: extracted.url || url,
        last_reviewed_at: safeDateSlice(),
      })
      toast({
        title: 'Conteúdo obtido com sucesso!',
        description: 'O texto e título do link foram carregados no formulário.',
      })
    } catch (err: any) {
      toast({
        title: 'Falha ao buscar URL',
        description:
          err.message || 'O site pode exigir login fechado ou bloquear leituras automáticas.',
        variant: 'destructive',
      })
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold">
                Ô
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-800">Conversas</h2>
                <p className="text-[11px] text-slate-500">Histórico de atendimento</p>
              </div>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 text-teal-700 border-teal-200 hover:bg-teal-50"
                  onClick={startNewConversation}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Nova conversa</TooltipContent>
            </Tooltip>
          </div>

          <div className="p-3">
            <Button
              onClick={startNewConversation}
              className="w-full bg-teal-600 hover:bg-teal-700 text-white justify-start gap-2 text-xs h-9 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Nova conversa
            </Button>
          </div>

          <ScrollArea className="flex-1 px-3">
            <div className="space-y-1 pb-4">
              {conversations.length === 0 ? (
                <div className="text-center text-xs text-slate-400 py-8 px-2">
                  Nenhuma conversa anterior encontrada.
                </div>
              ) : (
                conversations.map((conv) => {
                  const isSelected = conv.id === conversationId
                  const title = conv.title || 'Atendimento Ô Vila!'
                  return (
                    <button
                      key={conv.id}
                      onClick={() => selectConversation(conv)}
                      className={`w-full text-left p-2.5 rounded-lg text-xs transition-colors flex items-start gap-2.5 ${
                        isSelected
                          ? 'bg-teal-50 text-teal-900 font-medium border border-teal-200'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-teal-600" />
                      <div className="truncate flex-1">
                        <div className="truncate">{title}</div>
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          {conv?.updated ? formatBRDate(conv.updated) : '—'}
                        </span>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </ScrollArea>

          <div className="p-3 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-500">
            <p className="font-medium text-slate-700">Vilamaior Contabilidade</p>
            <p className="truncate">Sócio: {user?.name || 'Administrador'}</p>
          </div>
        </aside>
      )}

      {/* Conteúdo Central */}
      <div className="flex-1 flex flex-col bg-slate-50 min-w-0">
        {/* Top Header com Seletor de Abas (Conversa vs Conhecimento) */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-teal-700 to-teal-500 text-white flex items-center justify-center shadow-sm font-bold text-lg shrink-0">
              Ô
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-semibold text-slate-900 truncate text-base">Ô Vila!</h1>
                <Badge className="bg-teal-100 text-teal-800 border-teal-200 text-[10px] hover:bg-teal-100 hidden sm:inline-flex">
                  Secretário Virtual & Especialista MEI / Agro / Frota
                </Badge>
              </div>
              <p className="text-xs text-slate-500 truncate">
                Vilamaior Organização Contábil & Assessoria Contábil LT
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Abas Integradas: Chat e Base de Conhecimento */}
            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as 'chat' | 'knowledge' | 'sources')}
              className="w-auto"
            >
              <TabsList className="bg-slate-100 p-1 h-9">
                <TabsTrigger
                  value="chat"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>Conversa</span>
                </TabsTrigger>
                <TabsTrigger
                  value="knowledge"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Base de Conhecimento</span>
                </TabsTrigger>
                {isManager && (
                  <TabsTrigger
                    value="sources"
                    className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Fontes de Aprendizado</span>
                  </TabsTrigger>
                )}
              </TabsList>
            </Tabs>

            {/* Ações contextuais de acordo com a aba */}
            {activeTab === 'chat' && (
              <>
                {isManager && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTeachDialogOpen(true)}
                    className="text-xs text-teal-700 border-teal-200 hover:bg-teal-50 gap-1.5 h-8 hidden md:flex"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Ensinar Ô Vila</span>
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={startNewConversation}
                  className="text-xs lg:hidden gap-1.5 h-8"
                >
                  <Plus className="w-3.5 h-3.5" /> Nova
                </Button>
              </>
            )}

            {activeTab === 'knowledge' && isManager && (
              <Button
                size="sm"
                onClick={openNewKbDialog}
                className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo Artigo</span>
              </Button>
            )}

            {activeTab === 'sources' && isManager && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSyncAllSources}
                  disabled={syncingAll}
                  className="text-xs border-teal-200 text-teal-700 hover:bg-teal-50 gap-1.5 h-8"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
                  <span>{syncingAll ? 'Sincronizando...' : 'Sincronizar Todas'}</span>
                </Button>
                <Button
                  size="sm"
                  onClick={openNewSourceDialog}
                  className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Fonte</span>
                </Button>
              </div>
            )}
          </div>
        </header>
=======
  // Ensinar via diálogo rápido com comando "aprenda:"
  const handleQuickTeach = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!teachPrompt.trim()) return

    const fullInstruction = `aprenda: ${teachPrompt.trim()}`
    setTeachDialogOpen(false)
    setTeachPrompt('')
    setActiveTab('chat')
    await handleSend(fullInstruction)
  }

  const getCategoryBadgeClass = (category?: string) => {
    switch (category) {
      case 'mei':
        return 'bg-purple-100 text-purple-800 border-purple-200'
      case 'rural':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200'
      case 'transporte':
        return 'bg-blue-100 text-blue-800 border-blue-200'
      case 'honorarios':
        return 'bg-amber-100 text-amber-800 border-amber-200'
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200'
    }
  }

  return (
    <div className="flex h-screen bg-slate-100 overflow-hidden">
      {/* Sidebar de Histórico de Conversas */}
      {sidebarOpen && (
=======
    } finally {
      setFetchingUrl(false)
    }
  }

  // Ensinar via diálogo rápido com comando "aprenda:"
  const handleQuickTeach = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!teachPrompt.trim()) return

    const fullInstruction = `aprenda: ${teachPrompt.trim()}`
    setTeachDialogOpen(false)
    setTeachPrompt('')
    setActiveTab('chat')
    await handleSend(fullInstruction)
  }

  const getCategoryBadgeClass = (category?: string) => {
    switch (category) {
      case 'mei':
        return 'bg-purple-100 text-purple-800 border-purple-200'
      case 'rural':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200'
      case 'transporte':
        return 'bg-blue-100 text-blue-800 border-blue-200'
      case 'honorarios':
        return 'bg-amber-100 text-amber-800 border-amber-200'
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200'
    }
  }

  return (
    <div className="flex h-screen bg-slate-100 overflow-hidden">
      {/* Sidebar de Histórico de Conversas */}
      {sidebarOpen && (
=======
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold">
                Ô
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-800">Conversas</h2>
                <p className="text-[11px] text-slate-500">Histórico de atendimento</p>
              </div>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 text-teal-700 border-teal-200 hover:bg-teal-50"
                  onClick={startNewConversation}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Nova conversa</TooltipContent>
            </Tooltip>
          </div>

          <div className="p-3">
            <Button
              onClick={startNewConversation}
              className="w-full bg-teal-600 hover:bg-teal-700 text-white justify-start gap-2 text-xs h-9 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Nova conversa
            </Button>
          </div>

          <ScrollArea className="flex-1 px-3">
            <div className="space-y-1 pb-4">
              {conversations.length === 0 ? (
                <div className="text-center text-xs text-slate-400 py-8 px-2">
                  Nenhuma conversa anterior encontrada.
                </div>
              ) : (
                conversations.map((conv) => {
                  const isSelected = conv.id === conversationId
                  const title = conv.title || 'Atendimento Ô Vila!'
                  return (
                    <button
                      key={conv.id}
                      onClick={() => selectConversation(conv)}
                      className={`w-full text-left p-2.5 rounded-lg text-xs transition-colors flex items-start gap-2.5 ${
                        isSelected
                          ? 'bg-teal-50 text-teal-900 font-medium border border-teal-200'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-teal-600" />
                      <div className="truncate flex-1">
                        <div className="truncate">{title}</div>
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          {conv?.updated ? formatBRDate(conv.updated) : '—'}
                        </span>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </ScrollArea>

          <div className="p-3 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-500">
            <p className="font-medium text-slate-700">Vilamaior Contabilidade</p>
            <p className="truncate">Sócio: {user?.name || 'Administrador'}</p>
          </div>
        </aside>
      )}

      {/* Conteúdo Central */}
      <div className="flex-1 flex flex-col bg-slate-50 min-w-0">
        {/* Top Header com Seletor de Abas (Conversa vs Conhecimento) */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-teal-700 to-teal-500 text-white flex items-center justify-center shadow-sm font-bold text-lg shrink-0">
              Ô
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-semibold text-slate-900 truncate text-base">Ô Vila!</h1>
                <Badge className="bg-teal-100 text-teal-800 border-teal-200 text-[10px] hover:bg-teal-100 hidden sm:inline-flex">
                  Secretário Virtual & Especialista MEI / Agro / Frota
                </Badge>
              </div>
              <p className="text-xs text-slate-500 truncate">
                Vilamaior Organização Contábil & Assessoria Contábil LT
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Abas Integradas: Chat e Base de Conhecimento */}
            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as 'chat' | 'knowledge' | 'sources')}
              className="w-auto"
            >
              <TabsList className="bg-slate-100 p-1 h-9">
                <TabsTrigger
                  value="chat"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>Conversa</span>
                </TabsTrigger>
                <TabsTrigger
                  value="knowledge"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Base de Conhecimento</span>
                </TabsTrigger>
                {isManager && (
                  <TabsTrigger
                    value="sources"
                    className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Fontes de Aprendizado</span>
                  </TabsTrigger>
                )}
              </TabsList>
            </Tabs>

            {/* Ações contextuais de acordo com a aba */}
            {activeTab === 'chat' && (
              <>
                {isManager && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTeachDialogOpen(true)}
                    className="text-xs text-teal-700 border-teal-200 hover:bg-teal-50 gap-1.5 h-8 hidden md:flex"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Ensinar Ô Vila</span>
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={startNewConversation}
                  className="text-xs lg:hidden gap-1.5 h-8"
                >
                  <Plus className="w-3.5 h-3.5" /> Nova
                </Button>
              </>
            )}

            {activeTab === 'knowledge' && isManager && (
              <Button
                size="sm"
                onClick={openNewKbDialog}
                className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo Artigo</span>
              </Button>
            )}

            {activeTab === 'sources' && isManager && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSyncAllSources}
                  disabled={syncingAll}
                  className="text-xs border-teal-200 text-teal-700 hover:bg-teal-50 gap-1.5 h-8"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
                  <span>{syncingAll ? 'Sincronizando...' : 'Sincronizar Todas'}</span>
                </Button>
                <Button
                  size="sm"
                  onClick={openNewSourceDialog}
                  className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Fonte</span>
                </Button>
              </div>
            )}
          </div>
        </header>
=======
  // Ensinar via diálogo rápido com comando "aprenda:"
  const handleQuickTeach = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!teachPrompt.trim()) return

    const fullInstruction = `aprenda: ${teachPrompt.trim()}`
    setTeachDialogOpen(false)
    setTeachPrompt('')
    setActiveTab('chat')
    await handleSend(fullInstruction)
  }

  const getCategoryBadgeClass = (category?: string) => {
    switch (category) {
      case 'mei':
        return 'bg-purple-100 text-purple-800 border-purple-200'
      case 'rural':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200'
      case 'transporte':
        return 'bg-blue-100 text-blue-800 border-blue-200'
      case 'honorarios':
        return 'bg-amber-100 text-amber-800 border-amber-200'
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200'
    }
  }

  return (
    <div className="flex h-screen bg-slate-100 overflow-hidden">
      {/* Sidebar de Histórico de Conversas */}
      {sidebarOpen && (
        <aside className="w-72 border-r border-slate-200 bg-white flex flex-col shrink-0">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold">
                Ô
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-800">Conversas</h2>
                <p className="text-[11px] text-slate-500">Histórico de atendimento</p>
              </div>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 text-teal-700 border-teal-200 hover:bg-teal-50"
                  onClick={startNewConversation}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Nova conversa</TooltipContent>
            </Tooltip>
          </div>

          <div className="p-3">
            <Button
              onClick={startNewConversation}
              className="w-full bg-teal-600 hover:bg-teal-700 text-white justify-start gap-2 text-xs h-9 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Nova conversa
            </Button>
          </div>

          <ScrollArea className="flex-1 px-3">
            <div className="space-y-1 pb-4">
              {conversations.length === 0 ? (
                <div className="text-center text-xs text-slate-400 py-8 px-2">
                  Nenhuma conversa anterior encontrada.
                </div>
              ) : (
                conversations.map((conv) => {
                  const isSelected = conv.id === conversationId
                  const title = conv.title || 'Atendimento Ô Vila!'
                  return (
                    <button
                      key={conv.id}
                      onClick={() => selectConversation(conv)}
                      className={`w-full text-left p-2.5 rounded-lg text-xs transition-colors flex items-start gap-2.5 ${
                        isSelected
                          ? 'bg-teal-50 text-teal-900 font-medium border border-teal-200'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-teal-600" />
                      <div className="truncate flex-1">
                        <div className="truncate">{title}</div>
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          {conv?.updated ? formatBRDate(conv.updated) : '—'}
                        </span>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </ScrollArea>

          <div className="p-3 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-500">
            <p className="font-medium text-slate-700">Vilamaior Contabilidade</p>
            <p className="truncate">Sócio: {user?.name || 'Administrador'}</p>
          </div>
        </aside>
      )}

      {/* Conteúdo Central */}
      <div className="flex-1 flex flex-col bg-slate-50 min-w-0">
        {/* Top Header com Seletor de Abas (Conversa vs Conhecimento) */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-teal-700 to-teal-500 text-white flex items-center justify-center shadow-sm font-bold text-lg shrink-0">
              Ô
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-semibold text-slate-900 truncate text-base">Ô Vila!</h1>
                <Badge className="bg-teal-100 text-teal-800 border-teal-200 text-[10px] hover:bg-teal-100 hidden sm:inline-flex">
                  Secretário Virtual & Especialista MEI / Agro / Frota
                </Badge>
              </div>
              <p className="text-xs text-slate-500 truncate">
                Vilamaior Organização Contábil & Assessoria Contábil LT
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Abas Integradas: Chat e Base de Conhecimento */}
            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as 'chat' | 'knowledge' | 'sources')}
              className="w-auto"
            >
              <TabsList className="bg-slate-100 p-1 h-9">
                <TabsTrigger
                  value="chat"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>Conversa</span>
                </TabsTrigger>
                <TabsTrigger
                  value="knowledge"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Base de Conhecimento</span>
                </TabsTrigger>
                {isManager && (
                  <TabsTrigger
                    value="sources"
                    className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Fontes de Aprendizado</span>
                  </TabsTrigger>
                )}
              </TabsList>
            </Tabs>

            {/* Ações contextuais de acordo com a aba */}
            {activeTab === 'chat' && (
              <>
                {isManager && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTeachDialogOpen(true)}
                    className="text-xs text-teal-700 border-teal-200 hover:bg-teal-50 gap-1.5 h-8 hidden md:flex"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Ensinar Ô Vila</span>
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={startNewConversation}
                  className="text-xs lg:hidden gap-1.5 h-8"
                >
                  <Plus className="w-3.5 h-3.5" /> Nova
                </Button>
              </>
            )}

            {activeTab === 'knowledge' && isManager && (
              <Button
                size="sm"
                onClick={openNewKbDialog}
                className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo Artigo</span>
              </Button>
            )}

            {activeTab === 'sources' && isManager && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSyncAllSources}
                  disabled={syncingAll}
                  className="text-xs border-teal-200 text-teal-700 hover:bg-teal-50 gap-1.5 h-8"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
                  <span>{syncingAll ? 'Sincronizando...' : 'Sincronizar Todas'}</span>
                </Button>
                <Button
                  size="sm"
                  onClick={openNewSourceDialog}
                  className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Fonte</span>
                </Button>
              </div>
            )}
          </div>
        </header>
=======
                <Button
                  size="sm"
                  onClick={openNewSourceDialog}
                  className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Fonte</span>
                </Button>
              </div>
            )}
          </div>
        </header>=======
  const getCategoryBadgeClass = (category?: string) => {
    switch (category) {
      case 'mei':
        return 'bg-purple-100 text-purple-800 border-purple-200'
      case 'rural':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200'
      case 'transporte':
        return 'bg-blue-100 text-blue-800 border-blue-200'
      case 'honorarios':
        return 'bg-amber-100 text-amber-800 border-amber-200'
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200'
    }
  }
=======
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold">
                Ô
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-800">Conversas</h2>
                <p className="text-[11px] text-slate-500">Histórico de atendimento</p>
              </div>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 text-teal-700 border-teal-200 hover:bg-teal-50"
                  onClick={startNewConversation}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Nova conversa</TooltipContent>
            </Tooltip>
          </div>

          <div className="p-3">
            <Button
              onClick={startNewConversation}
              className="w-full bg-teal-600 hover:bg-teal-700 text-white justify-start gap-2 text-xs h-9 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Nova conversa
            </Button>
          </div>

          <ScrollArea className="flex-1 px-3">
            <div className="space-y-1 pb-4">
              {conversations.length === 0 ? (
                <div className="text-center text-xs text-slate-400 py-8 px-2">
                  Nenhuma conversa anterior encontrada.
                </div>
              ) : (
                conversations.map((conv) => {
                  const isSelected = conv.id === conversationId
                  const title = conv.title || 'Atendimento Ô Vila!'
                  return (
                    <button
                      key={conv.id}
                      onClick={() => selectConversation(conv)}
                      className={`w-full text-left p-2.5 rounded-lg text-xs transition-colors flex items-start gap-2.5 ${
                        isSelected
                          ? 'bg-teal-50 text-teal-900 font-medium border border-teal-200'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <MessageSquare className="w-4 h-4 shrink-0 mt-0.5 text-teal-600" />
                      <div className="truncate flex-1">
                        <div className="truncate">{title}</div>
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          {conv?.updated ? formatBRDate(conv.updated) : '—'}
                        </span>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </ScrollArea>

          <div className="p-3 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-500">
            <p className="font-medium text-slate-700">Vilamaior Contabilidade</p>
            <p className="truncate">Sócio: {user?.name || 'Administrador'}</p>
          </div>
        </aside>
      )}

      {/* Conteúdo Central */}
      <div className="flex-1 flex flex-col bg-slate-50 min-w-0">
        {/* Top Header com Seletor de Abas (Conversa vs Conhecimento) */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-teal-700 to-teal-500 text-white flex items-center justify-center shadow-sm font-bold text-lg shrink-0">
              Ô
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-semibold text-slate-900 truncate text-base">Ô Vila!</h1>
                <Badge className="bg-teal-100 text-teal-800 border-teal-200 text-[10px] hover:bg-teal-100 hidden sm:inline-flex">
                  Secretário Virtual & Especialista MEI / Agro / Frota
                </Badge>
              </div>
              <p className="text-xs text-slate-500 truncate">
                Vilamaior Organização Contábil & Assessoria Contábil LT
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Abas Integradas: Chat e Base de Conhecimento */}
            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as 'chat' | 'knowledge' | 'sources')}
              className="w-auto"
            >
              <TabsList className="bg-slate-100 p-1 h-9">
                <TabsTrigger
                  value="chat"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>Conversa</span>
                </TabsTrigger>
                <TabsTrigger
                  value="knowledge"
                  className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Base de Conhecimento</span>
                </TabsTrigger>
                {isManager && (
                  <TabsTrigger
                    value="sources"
                    className="text-xs px-3 py-1 data-[state=active]:bg-white data-[state=active]:text-teal-700 data-[state=active]:shadow-xs gap-1.5"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Fontes de Aprendizado</span>
                  </TabsTrigger>
                )}
              </TabsList>
            </Tabs>

            {/* Ações contextuais de acordo com a aba */}
            {activeTab === 'chat' && (
              <>
                {isManager && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTeachDialogOpen(true)}
                    className="text-xs text-teal-700 border-teal-200 hover:bg-teal-50 gap-1.5 h-8 hidden md:flex"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Ensinar Ô Vila</span>
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={startNewConversation}
                  className="text-xs lg:hidden gap-1.5 h-8"
                >
                  <Plus className="w-3.5 h-3.5" /> Nova
                </Button>
              </>
            )}

            {activeTab === 'knowledge' && isManager && (
              <Button
                size="sm"
                onClick={openNewKbDialog}
                className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo Artigo</span>
              </Button>
            )}

            {activeTab === 'sources' && isManager && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSyncAllSources}
                  disabled={syncingAll}
                  className="text-xs border-teal-200 text-teal-700 hover:bg-teal-50 gap-1.5 h-8"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
                  <span>{syncingAll ? 'Sincronizando...' : 'Sincronizar Todas'}</span>
                </Button>
                <Button
                  size="sm"
                  onClick={openNewSourceDialog}
                  className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 h-8 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Fonte</span>
                </Button>
              </div>
            )}
          </div>
        </header>

        {/* ===================== ABA 1: CHAT DO AGENTE Ô VILA! ===================== */}
        {activeTab === 'chat' && (
          <ErrorBoundary
            fallbackTitle="Instabilidade na conversa do assistente"
            fallbackMessage="Ocorreu um erro no painel de mensagens do Ô Vila. Você pode recarregar ou iniciar nova conversa sem perder seus dados."
            onReset={startNewConversation}
          >
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* Mensagens */}
            <div className="flex-1 overflow-hidden relative">
              <ScrollArea className="h-full p-4 md:p-6" ref={scrollRef}>
                <div className="max-w-4xl mx-auto space-y-6 pb-6">
                  {loadingHistory ? (
                    <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-2">
                      <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
                      <span className="text-sm">Carregando histórico da conversa...</span>
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="py-8 md:py-12 animate-fade-in space-y-6">
                      {/* Hero do Agente Unificado */}
                      <div className="text-center max-w-xl mx-auto space-y-3">
                        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-teal-50 border border-teal-100 text-teal-600 mb-1 shadow-sm">
                          <Sparkles className="w-8 h-8" />
                        </div>
                        <h2 className="text-2xl font-bold text-slate-900">
                          Olá! Sou o agente nativo Ô Vila!
                        </h2>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          Seu secretário virtual e especialista completo da{' '}
                          <span className="font-medium text-slate-800">
                            Vilamaior Organização Contábil
                          </span>
                          . Incorporo todas as orientações sobre{' '}
                          <strong className="text-teal-700 font-semibold">MEI e ME</strong>, regras
                          de agronegócio e transportadoras, finanças e a nossa{' '}
                          <strong className="text-teal-700 font-semibold">
                            Base de Conhecimento viva
                          </strong>
                          . Você pode me perguntar ou me ensinar novas instruções a qualquer
                          momento.
                        </p>
                        {isManager && (
                          <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-teal-50 border border-teal-200 rounded-full text-xs text-teal-800">
                            <GraduationCap className="w-4 h-4 text-teal-600 shrink-0" />
                            <span>
                              <strong>Dica do Gestor:</strong> Comece com &quot;aprenda:&quot; para
                              salvar novas regras na Base de Conhecimento!
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Sugestões rápidas */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-w-4xl mx-auto">
                        {SUGGESTIONS.map((item, idx) => {
                          const Icon = item.icon
                          return (
                            <Card
                              key={idx}
                              onClick={() => handleSend(item.prompt)}
                              className="p-3.5 border-slate-200 hover:border-teal-500 hover:shadow-md transition-all cursor-pointer bg-white group flex flex-col justify-between"
                            >
                              <div className="flex items-center gap-2.5 mb-1.5">
                                <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center group-hover:bg-teal-600 group-hover:text-white transition-colors">
                                  <Icon className="w-4 h-4" />
                                </div>
                                <span className="text-xs font-semibold text-slate-800">
                                  {item.label}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                                {item.prompt}
                              </p>
                            </Card>
                          )
                        })}
                      </div>
                    </div>
                  ) : (
                    messages.map((msg, index) => {
                      const isUser = msg.role === 'user'
                      const hasContent = Boolean(msg?.content && msg.content.trim().length > 0)

                      return (
                        <div
                          key={msg.id || index}
                          className={`flex gap-3 animate-fade-in ${isUser ? 'flex-row-reverse' : ''}`}
                        >
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
                              isUser
                                ? 'bg-blue-900 text-white'
                                : 'bg-gradient-to-tr from-teal-700 to-teal-500 text-white font-bold text-sm'
                            }`}
                          >
                            {isUser ? <User className="w-4 h-4" /> : 'Ô'}
                          </div>

                          <div
                            className={`p-4 rounded-2xl max-w-[88%] text-sm leading-relaxed shadow-sm ${
                              isUser
                                ? 'bg-blue-900 text-white rounded-tr-sm'
                                : 'bg-white border border-slate-200 text-slate-800 rounded-tl-sm'
                            }`}
                          >
                            {hasContent ? (
                              <div className="space-y-3">
                                {isUser ? (
                                  <div className="whitespace-pre-wrap leading-relaxed">
                                    {cleanMessageContent(msg.content)}
                                  </div>
                                ) : (
                                  <MarkdownRenderer content={cleanMessageContent(msg.content)} />
                                )}

                                {/* Bloco de Relatório Imprimível / Download PDF se detectado */}
                                {!isUser &&
                                  (() => {
                                    if (!msg?.content) return null
                                    const report = extractVilaReport(msg.content)
                                    if (!report) return null

                                    const msgKey = msg.id || String(index)
                                    const isDownloading = downloadingReportId === msgKey
                                    const isPrinting = printingMessageId === msgKey

                                    return (
                                      <div className="mt-3 p-3.5 bg-teal-50/90 border border-teal-200/80 rounded-xl space-y-3 shadow-xs">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-teal-100 pb-2.5">
                                          <div className="flex items-center gap-2">
                                            <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                                              <FileSpreadsheet className="w-4 h-4" />
                                            </div>
                                            <div>
                                              <h4 className="text-xs font-bold text-teal-950">
                                                {report.title}
                                              </h4>
                                              <p className="text-[11px] text-teal-700">
                                                {report.period
                                                  ? `Período: ${report.period} • `
                                                  : ''}
                                                {(report.rows ?? []).length}{' '}
                                                {(report.rows ?? []).length === 1
                                                  ? 'registro'
                                                  : 'registros'}
                                              </p>
                                            </div>
                                          </div>

                                          <div className="flex items-center gap-1.5 self-start sm:self-auto flex-wrap">
                                            {/* Botão Principal: Baixar PDF formatado */}
                                            <Button
                                              size="sm"
                                              onClick={() => handleDownloadPdf(msgKey, report)}
                                              disabled={isDownloading || isPrinting}
                                              className="bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs gap-1.5 shadow-sm h-8"
                                            >
                                              {isDownloading ? (
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                              ) : (
                                                <Download className="w-3.5 h-3.5" />
                                              )}
                                              <span>
                                                {isDownloading ? 'Gerando PDF...' : 'Baixar PDF'}
                                              </span>
                                            </Button>

                                            {/* Botão Secundário: Imprimir no navegador */}
                                            <Button
                                              size="sm"
                                              variant="outline"
                                              onClick={() => handlePrintReport(msgKey, report)}
                                              disabled={isDownloading || isPrinting}
                                              className="border-teal-300 text-teal-800 hover:bg-teal-100/70 font-medium text-xs gap-1 h-8"
                                              title="Imprimir layout timbrado Vilamaior"
                                            >
                                              {isPrinting ? (
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                              ) : (
                                                <Printer className="w-3.5 h-3.5" />
                                              )}
                                              <span className="hidden sm:inline">Imprimir</span>
                                            </Button>
                                          </div>
                                        </div>

                                        {/* Ações sugeridas pelo relatório, se existirem */}
                                        {Array.isArray(report.actions) && report.actions.length > 0 && (
                                          <div className="flex flex-wrap items-center gap-1.5 p-2 bg-white rounded-lg border border-teal-100">
                                            <span className="text-[10px] font-semibold text-teal-900 uppercase tracking-wide">
                                              Ações sugeridas:
                                            </span>
                                            {report.actions.map((act, actIdx) => (
                                              <span
                                                key={actIdx}
                                                className="text-[10px] px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200"
                                              >
                                                {act}
                                              </span>
                                            ))}
                                          </div>
                                        )}

                                        <div className="overflow-x-auto rounded-lg border border-teal-100/80 bg-white">
                                          <table className="w-full text-[11px] text-left border-collapse">
                                            <thead>
                                              <tr className="bg-teal-100/50 text-teal-900 border-b border-teal-100">
                                                {(Array.isArray(report.columns) ? report.columns : []).map((col, cIdx) => (
                                                  <th
                                                    key={cIdx}
                                                    className="px-2.5 py-1.5 font-semibold"
                                                  >
                                                    {col}
                                                  </th>
                                                ))}
                                              </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 text-slate-700">
                                              {(Array.isArray(report.rows) ? report.rows : []).slice(0, 5).map((row, rIdx) => (
                                                <tr key={rIdx} className="hover:bg-slate-50/70">
                                                  {(Array.isArray(row) ? row : []).map((val, cellIdx) => (
                                                    <td key={cellIdx} className="px-2.5 py-1.5">
                                                      {String(val ?? '')}
                                                    </td>
                                                  ))}
                                                </tr>
                                              ))}
                                            </tbody>
                                          </table>
                                          {(report.rows ?? []).length > 5 && (
                                            <div className="px-2.5 py-1 text-[10px] text-teal-700 bg-teal-50/50 text-center font-medium border-t border-teal-100">
                                              + {(report.rows ?? []).length - 5} itens no arquivo PDF
                                              completo
                                            </div>
                                          )}
                                        </div>
                                        {report.summary && (
                                          <div className="text-[11px] font-semibold text-teal-900 flex items-center justify-between bg-white px-2.5 py-1.5 rounded-md border border-teal-100">
                                            <span>Totais apurados:</span>
                                            <span>{report.summary}</span>
                                          </div>
                                        )}
                                      </div>
                                    )
                                  })()}
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 text-slate-500 italic py-1">
                                <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                                <span>
                                  Ô Vila! está consultando a base e formulando a resposta...
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })
                  )}

                  {/* Status de Tool em execução */}
                  {activeToolName && (
                    <div className="flex items-center gap-2 text-xs text-teal-700 bg-teal-50 border border-teal-200 px-3 py-2 rounded-lg w-fit animate-pulse">
                      <Wrench className="w-3.5 h-3.5 text-teal-600" />
                      <span>{activeToolName}</span>
                    </div>
                  )}

                  <div ref={bottomRef} />
                </div>
              </ScrollArea>
            </div>

            {/* Input bar com suporte a imagem, áudio e links */}
            <div className="p-3 md:p-4 bg-white border-t border-slate-200 shrink-0">
              <div className="max-w-4xl mx-auto space-y-2">
                {/* Visualizador de Anexos Pendentes */}
                {(selectedImage || selectedAudio || isRecording) && (
                  <div className="flex flex-wrap items-center gap-2 p-2 bg-slate-50 rounded-xl border border-slate-200 animate-fade-in text-xs">
                    {/* Imagem Selecionada */}
                    {selectedImage && (
                      <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-teal-200 shadow-xs">
                        <img
                          src={selectedImage.previewUrl}
                          alt="Prévia"
                          className="w-8 h-8 rounded object-cover border border-slate-200"
                        />
                        <div className="max-w-[140px] truncate">
                          <span className="font-medium text-slate-700 block truncate">
                            {selectedImage.file.name}
                          </span>
                          <span className="text-[10px] text-teal-600 font-semibold uppercase">
                            Imagem
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedImage(null)}
                          className="text-slate-400 hover:text-red-500 p-0.5 rounded-full"
                          title="Remover imagem"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Áudio Selecionado */}
                    {selectedAudio && (
                      <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-teal-200 shadow-xs">
                        <div className="w-7 h-7 rounded bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                          <Mic className="w-4 h-4" />
                        </div>
                        <div className="max-w-[150px] truncate">
                          <span className="font-medium text-slate-700 block truncate">
                            {selectedAudio.name}
                          </span>
                          <span className="text-[10px] text-teal-600 font-semibold uppercase">
                            Áudio para Transcrição
                          </span>
                        </div>
                        {selectedAudio.url && (
                          <audio src={selectedAudio.url} controls className="h-6 w-36" />
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedAudio(null)}
                          className="text-slate-400 hover:text-red-500 p-0.5 rounded-full"
                          title="Remover áudio"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Gravador ativo */}
                    {isRecording && (
                      <div className="flex items-center gap-2.5 bg-red-50 border border-red-200 text-red-700 px-3 py-1.5 rounded-lg">
                        <Radio className="w-4 h-4 animate-pulse text-red-600" />
                        <span className="font-medium">Gravando áudio: {recordingSeconds}s</span>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            onClick={stopRecording}
                            className="h-6 px-2 text-[10px] gap-1"
                          >
                            <Square className="w-3 h-3 fill-current" /> Parar
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={cancelRecording}
                            className="h-6 px-1.5 text-[10px] text-slate-600 hover:text-red-600"
                          >
                            Cancelar
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex gap-2 items-end">
                  {/* Inputs ocultos de imagem e áudio */}
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handleImageSelect}
                  />
                  <input
                    type="file"
                    ref={audioInputRef}
                    accept="audio/*,.mp3,.m4a,.wav,.ogg"
                    className="hidden"
                    onChange={handleAudioFileSelect}
                  />

                  {/* Botões de Ação Multimodal */}
                  <div className="flex items-center gap-1 shrink-0 pb-1">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={loading || isRecording}
                          className="h-9 w-9 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-lg"
                        >
                          <ImageIcon className="w-4 h-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        Anexar imagem (foto de nota fiscal, documento, comprovante)
                      </TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            if (isRecording) {
                              stopRecording()
                            } else {
                              startRecording()
                            }
                          }}
                          disabled={loading}
                          className={`h-9 w-9 rounded-lg ${
                            isRecording
                              ? 'bg-red-100 text-red-600 animate-pulse'
                              : 'text-slate-500 hover:text-teal-700 hover:bg-teal-50'
                          }`}
                        >
                          {isRecording ? (
                            <MicOff className="w-4 h-4" />
                          ) : (
                            <Mic className="w-4 h-4" />
                          )}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        {isRecording ? 'Parar gravação' : 'Gravar áudio via microfone'}
                      </TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => audioInputRef.current?.click()}
                          disabled={loading || isRecording}
                          className="h-9 w-9 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-lg hidden sm:flex"
                        >
                          <Play className="w-4 h-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        Anexar arquivo de áudio (.m4a, .mp3, .ogg, .wav)
                      </TooltipContent>
                    </Tooltip>
                  </div>

                  <div className="flex-1 relative">
                    <Textarea
                      ref={textareaRef}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder="Pergunte ao Ô Vila!, cole links de sites/artigos, envie fotos de guias ou ensine com 'aprenda: ...'"
                      rows={1}
                      className="min-h-[46px] max-h-36 resize-none py-3 text-sm focus-visible:ring-teal-600 rounded-xl bg-slate-50 focus:bg-white transition-colors"
                      disabled={loading || isRecording}
                    />
                  </div>

                  <Button
                    onClick={() => handleSend()}
                    disabled={loading || (!input.trim() && !selectedImage && !selectedAudio)}
                    className="h-[46px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white shadow-sm flex items-center gap-2 shrink-0"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span className="hidden sm:inline text-xs font-medium">Enviar</span>
                      </>
                    )}
                  </Button>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400 px-1 pt-1">
                  <span className="truncate">
                    Suporta imagens de notas/guias, áudios transcritos e links da web. Inicie com{' '}
                    <code className="text-teal-700 bg-teal-50 px-1 rounded">aprenda:</code> para
                    gravar.
                  </span>
                  <span className="hidden md:inline shrink-0">Vilamaior Organização Contábil</span>
                </div>
              </div>
            </div>
          </div>
        </ErrorBoundary>
      )}

      {/* ===================== ABA 2: BASE DE CONHECIMENTO INCORPORADA ===================== */}
      {activeTab === 'knowledge' && (
        <ErrorBoundary
          inline
          fallbackTitle="Instabilidade na Base de Conhecimento"
          fallbackMessage="Não foi possível exibir os artigos da Base de Conhecimento neste momento. As demais abas continuam operando normalmente."
          onReset={loadKnowledgeBase}
        >
          <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
            {/* Header explicativo da Base de Conhecimento */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-teal-600" />
                  Base de Conhecimento do Ô Vila!
                </h2>
                <p className="text-xs text-slate-500 mt-1 max-w-2xl">
                  Todo o conhecimento técnico do escritório (MEI, regras tributárias, procedimentos
                  internos, parâmetros rurais e de frete). O agente Ô Vila! consulta esses registros
                  em tempo real para responder clientes e apoiar a gestão.
                </p>
              </div>

              {/* Botão de Ensinar / Adicionar */}
              {isManager && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTeachDialogOpen(true)}
                    className="text-xs border-teal-200 text-teal-700 hover:bg-teal-50 gap-1.5"
                  >
                    <GraduationCap className="w-4 h-4" />
                    Ensinar na Conversa
                  </Button>
                  <Button
                    size="sm"
                    onClick={openNewKbDialog}
                    className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Adicionar Artigo
                  </Button>
                </div>
              )}
            </div>

            {/* SEÇÃO QUICK-TIPS: Dicas Rápidas por Área mais consultada */}
            <div className="bg-gradient-to-r from-teal-50 via-cyan-50 to-blue-50 border border-teal-200 rounded-xl p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-teal-900">
                  <Sparkles className="w-4 h-4 text-teal-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider">
                    Quick-Tips • Áreas Mais Consultadas do Escritório
                  </h3>
                </div>
                <Badge
                  variant="outline"
                  className="bg-white text-teal-800 text-[10px] border-teal-300"
                >
                  Acesso Imediato
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {[
                  {
                    area: 'MEI & Faturamento',
                    tip: 'Limite anual R$ 81.000,00. Emissão de DASN até 31 de maio. Vencimento mensal dia 20.',
                    cat: 'mei',
                  },
                  {
                    area: 'Simples Nacional & DEFIS',
                    tip: 'Guia DAS unificada vence no dia 20. Fator R apurado mês a mês para alíquotas de serviços.',
                    cat: 'geral',
                  },
                  {
                    area: 'Produtor Rural & Livro Caixa',
                    tip: 'LCDPR obrigatório para receita bruta > R$ 4,8 mi. Retenção de Funrural e regularidade de CCIR.',
                    cat: 'rural',
                  },
                  {
                    area: 'Transporte & CTE',
                    tip: 'Emissão de MDF-e e CTe interestadual exige CIOT e RNTRC ativo da ANTT.',
                    cat: 'transporte',
                  },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    onClick={() => {
                      setKbFilterCategory(item.cat)
                      setKbSearch('')
                    }}
                    className="p-3 bg-white/90 hover:bg-white border border-teal-100 rounded-lg cursor-pointer hover:shadow-xs transition-all space-y-1"
                  >
                    <div className="text-[11px] font-bold text-teal-950 flex items-center justify-between">
                      <span>{item.area}</span>
                      <span className="text-[10px] text-teal-600">Ver ↗</span>
                    </div>
                    <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                      {item.tip}
                    </p>
                  </div>
                ))}
              </div>
            </div>
            {/* Filtros e Busca */}
            <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm flex flex-col sm:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  value={kbSearch}
                  onChange={(e) => setKbSearch(e.target.value)}
                  placeholder="Pesquisar por título, tags ou conteúdo..."
                  className="pl-9 text-xs h-9"
                />
              </div>

              <div className="w-full sm:w-48">
                <Select value={kbFilterCategory} onValueChange={(val) => setKbFilterCategory(val)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Categoria" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todas">Todas as categorias</SelectItem>
                    <SelectItem value="mei">MEI & Microempresa</SelectItem>
                    <SelectItem value="rural">Agronegócio & Rural</SelectItem>
                    <SelectItem value="transporte">Transporte & Cargas</SelectItem>
                    <SelectItem value="honorarios">Honorários & Contratos</SelectItem>
                    <SelectItem value="geral">Geral / Escritório</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Listagem de Artigos de Conhecimento */}
            {kbLoading ? (
              <div className="flex items-center justify-center py-20 text-slate-400 gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
                <span className="text-sm">Carregando artigos de conhecimento...</span>
              </div>
            ) : kbItems.length === 0 ? (
              <div className="text-center py-16 bg-white border border-dashed border-slate-300 rounded-xl space-y-3">
                <BookOpen className="w-10 h-10 text-slate-300 mx-auto" />
                <h3 className="text-sm font-semibold text-slate-700">Nenhum artigo encontrado</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Adicione artigos para alimentar o conhecimento do Ô Vila! ou limpe os filtros de
                  pesquisa.
                </p>
                {isManager && (
                  <Button
                    size="sm"
                    onClick={openNewKbDialog}
                    className="bg-teal-600 hover:bg-teal-700 text-white text-xs mt-2"
                  >
                    + Criar primeiro artigo
                  </Button>
                )}
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {kbItems.map((item) => {
                  const category = item.category || 'geral'
                  return (
                    <Card
                      key={item.id}
                      className="border-slate-200 shadow-sm hover:shadow-md transition-shadow bg-white flex flex-col justify-between"
                    >
                      <CardHeader className="p-4 pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <Badge
                              variant="outline"
                              className={`text-[10px] uppercase font-semibold tracking-wider ${getCategoryBadgeClass(
                                category,
                              )}`}
                            >
                              {category}
                            </Badge>
                            <CardTitle className="text-sm font-bold text-slate-900 leading-snug">
                              {item.title}
                            </CardTitle>
                          </div>

                          {isManager && (
                            <div className="flex items-center gap-1 shrink-0">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-slate-500 hover:text-teal-700 hover:bg-teal-50"
                                onClick={() => openEditKbDialog(item)}
                                title="Editar artigo"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-slate-500 hover:text-red-700 hover:bg-red-50"
                                onClick={() => handleDeleteKb(item.id, item.title)}
                                title="Excluir artigo"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          )}
                        </div>
                      </CardHeader>

                      <CardContent className="p-4 pt-2 space-y-3">
                        <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap line-clamp-4">
                          {item.content}
                        </p>

                        {item.source_url && (
                          <div className="flex items-center gap-1.5 text-[11px] text-teal-700 bg-teal-50 px-2.5 py-1 rounded-md border border-teal-100">
                            <Globe className="w-3 h-3 shrink-0" />
                            <span className="font-medium">Fonte:</span>
                            <a
                              href={item.source_url}
                              target="_blank"
                              rel="noreferrer"
                              className="underline truncate hover:text-teal-900"
                            >
                              {item.source_url}
                            </a>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-400">
                          {item.tags ? (
                            <div className="flex items-center gap-1 text-[10px] text-slate-500">
                              <Tag className="w-3 h-3 text-slate-400" />
                              <span>{item.tags}</span>
                            </div>
                          ) : (
                            <span />
                          )}
                          <div className="flex flex-col gap-0.5 text-right">
                            <span>
                              Revisado em:{' '}
                              {item?.last_reviewed_at
                                ? formatBRDate(item.last_reviewed_at)
                                : '—'}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              Atualizado:{' '}
                              {item?.updated || item?.created
                                ? formatBRDate(item.updated || item.created)
                                : '—'}
                            </span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            )}
          </div>
        </ErrorBoundary>
      )}

      {/* ===================== ABA 3: FONTES DE APRENDIZADO (PLATAFORMA DE CURSOS) ===================== */}
      {activeTab === 'sources' && isManager && (
        <ErrorBoundary
          inline
          fallbackTitle="Instabilidade nas Fontes de Aprendizado"
          fallbackMessage="Ocorreu uma falha ao exibir as fontes de aprendizado cadastradas. As demais funções do Ô Vila continuam ativas."
          onReset={loadLearningSources}
        >
          <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-4 md:p-6 space-y-4">
            {/* Header explicativo */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-teal-600" />
                  Fontes de Aprendizado & Cursos para o Ô Vila!
                </h2>
                <p className="text-xs text-slate-500 mt-1 max-w-2xl">
                  Cadastre plataformas de cursos, sites governamentais (Receita Federal, SEFAZ,
                  Simples Nacional) ou portais contábeis para especializar os conhecimentos técnicos
                  do agente conforme os acessos do Gestor.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSyncAllSources}
                  disabled={syncingAll}
                  className="text-xs border-teal-200 text-teal-700 hover:bg-teal-50 gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
                  {syncingAll ? 'Sincronizando...' : 'Sincronizar Todas'}
                </Button>
                <Button
                  size="sm"
                  onClick={openNewSourceDialog}
                  className="bg-teal-600 hover:bg-teal-700 text-white text-xs gap-1.5 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Nova Fonte
                </Button>
              </div>
            </div>

            {/* Aviso transparente sobre login fechado e plataformas com bloqueio */}
            <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-amber-950">
                  Aviso sobre Acessos e Plataformas Fechadas:
                </p>
                <p className="text-amber-800 leading-relaxed">
                  Cursos e portais com autenticação fechada (login por captcha, token de 2 fatores
                  ou firewall restrito) podem impedir a leitura web automática por bots. Nesses
                  casos, o gestor pode exportar o material ou apostila em PDF e enviar na conversa
                  ou cadastrar os artigos técnicos diretamente na Base de Conhecimento.
                </p>
              </div>
            </div>

            {/* Listagem de Fontes Cadastradas */}
            {sourcesLoading ? (
              <div className="flex items-center justify-center py-20 text-slate-400 gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-teal-600" />
                <span className="text-sm">Carregando plataformas e fontes...</span>
              </div>
            ) : sources.length === 0 ? (
              <div className="text-center py-16 bg-white border border-dashed border-slate-300 rounded-xl space-y-3">
                <GraduationCap className="w-10 h-10 text-slate-300 mx-auto" />
                <h3 className="text-sm font-semibold text-slate-700">Nenhuma fonte cadastrada</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Cadastre sites de cursos, portais legislativos ou plataformas de capacitação
                  contábil para o Ô Vila! aprender.
                </p>
                <Button
                  size="sm"
                  onClick={openNewSourceDialog}
                  className="bg-teal-600 hover:bg-teal-700 text-white text-xs mt-2"
                >
                  + Cadastrar primeira fonte
                </Button>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {sources.map((src) => {
                  const isSyncing = syncingSourceId === src.id
                  return (
                    <Card
                      key={src.id}
                      className="border-slate-200 shadow-sm hover:shadow-md transition-shadow bg-white flex flex-col justify-between"
                    >
                      <CardHeader className="p-4 pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 mb-1">
                              <Badge
                                variant="outline"
                                className={`text-[10px] font-semibold uppercase ${
                                  src.type === 'curso'
                                    ? 'bg-purple-50 text-purple-700 border-purple-200'
                                    : src.type === 'plataforma'
                                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                {src.type}
                              </Badge>
                              {src.is_active ? (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-700">
                                  Ativa
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-500">
                                  Inativa
                                </span>
                              )}
                            </div>
                            <CardTitle className="text-sm font-bold text-slate-900 leading-snug">
                              {src.title}
                            </CardTitle>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-slate-500 hover:text-teal-700 hover:bg-teal-50"
                              onClick={() => openEditSourceDialog(src)}
                              title="Editar fonte"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-slate-500 hover:text-red-700 hover:bg-red-50"
                              onClick={() => handleDeleteSource(src.id, src.title)}
                              title="Excluir fonte"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>
                      </CardHeader>

                      <CardContent className="p-4 pt-2 space-y-3">
                        <div className="flex items-center gap-1.5 text-xs text-teal-700 truncate">
                          <Globe className="w-3.5 h-3.5 shrink-0" />
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            className="underline truncate hover:text-teal-900"
                          >
                            {src.url}
                          </a>
                        </div>

                        {src.description && (
                          <p className="text-xs text-slate-600 line-clamp-2">{src.description}</p>
                        )}

                        {src.last_status && (
                          <div className="p-2 rounded bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-0.5">
                            <span className="font-semibold block text-slate-700">
                              Último status:
                            </span>
                            <p className="line-clamp-2">{src.last_status}</p>
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-400">
                          <span>
                            {src?.last_sync
                              ? `Sincronizado: ${formatBRDate(src.last_sync)}`
                              : 'Nunca sincronizado'}
                          </span>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleSyncSingleSource(src.id, src.title)}
                            disabled={isSyncing || syncingAll}
                            className="h-7 px-2.5 text-xs border-teal-200 text-teal-700 hover:bg-teal-50 gap-1.5"
                          >
                            <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                            <span>{isSyncing ? 'Buscando...' : 'Sincronizar'}</span>
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            )}
          </div>
        </ErrorBoundary>
      )}
    </div>

      {/* DIÁLOGO: CRIAR / EDITAR ARTIGO DA BASE DE CONHECIMENTO COM BUSCADOR DE LINK */}
      <ErrorBoundary
        inline
        fallbackTitle="Erro no formulário de artigo"
        fallbackMessage="Ocorreu um erro no diálogo de artigo da base de conhecimento."
        onReset={() => setKbDialogOpen(false)}
      >
        <Dialog open={kbDialogOpen} onOpenChange={setKbDialogOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingKbItem ? 'Editar Artigo de Conhecimento' : 'Novo Artigo de Conhecimento'}
            </DialogTitle>
          </DialogHeader>

          {/* Seção rápida para importar de link externo */}
          {!editingKbItem && (
            <div className="p-3 bg-teal-50/80 border border-teal-200 rounded-lg space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-950">
                <Globe className="w-3.5 h-3.5 text-teal-700" />
                <span>Preencher automaticamente a partir de Link / Artigo Web:</span>
              </div>
              <div className="flex gap-2">
                <Input
                  value={urlFetchInput}
                  onChange={(e) => setUrlFetchInput(e.target.value)}
                  placeholder="https://exemplo.com.br/artigo-tributario"
                  className="h-8 text-xs bg-white"
                  disabled={fetchingUrl}
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={handleFetchUrlToKb}
                  disabled={fetchingUrl || !urlFetchInput.trim()}
                  className="h-8 text-xs bg-teal-700 hover:bg-teal-800 text-white shrink-0 gap-1"
                >
                  {fetchingUrl ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ExternalLink className="w-3.5 h-3.5" />
                  )}
                  <span>{fetchingUrl ? 'Extraindo...' : 'Importar'}</span>
                </Button>
              </div>
            </div>
          )}

          <form onSubmit={handleSaveKb} className="space-y-3 pt-1">
            <div>
              <Label className="text-xs font-semibold">Título do Artigo</Label>
              <Input
                required
                value={kbForm.title}
                onChange={(e) => setKbForm({ ...kbForm, title: e.target.value })}
                placeholder="Ex.: MEI: Regras de Desenquadramento e Honorários"
                className="mt-1"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold">Categoria</Label>
                <Select
                  value={kbForm.category}
                  onValueChange={(val) => setKbForm({ ...kbForm, category: val })}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mei">MEI & Microempresa</SelectItem>
                    <SelectItem value="rural">Agronegócio & Rural</SelectItem>
                    <SelectItem value="transporte">Transporte & Cargas</SelectItem>
                    <SelectItem value="honorarios">Honorários & Contratos</SelectItem>
                    <SelectItem value="geral">Geral / Escritório</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-semibold">Tags (obrigatórias) *</Label>
                <Input
                  required
                  value={kbForm.tags}
                  onChange={(e) => setKbForm({ ...kbForm, tags: e.target.value })}
                  placeholder="ex: mei, honorarios, limite"
                  className="mt-1"
                />
              </div>
            </div>

            <div>
              <Label className="text-xs font-semibold">Data da Última Curadoria / Revisão</Label>
              <Input
                type="date"
                value={kbForm.last_reviewed_at}
                onChange={(e) => setKbForm({ ...kbForm, last_reviewed_at: e.target.value })}
                className="mt-1 text-xs"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold">URL / Link da Fonte (Opcional)</Label>
              <Input
                value={kbForm.source_url}
                onChange={(e) => setKbForm({ ...kbForm, source_url: e.target.value })}
                placeholder="https://..."
                className="mt-1"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold">Conteúdo e Orientações Técnicas</Label>
              <Textarea
                required
                rows={6}
                value={kbForm.content}
                onChange={(e) => setKbForm({ ...kbForm, content: e.target.value })}
                placeholder="Descreva as instruções, regras de valores, leis, procedimentos e prazos que o Ô Vila! deve saber..."
                className="mt-1 text-xs"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Ao salvar, o agente aprenderá automaticamente esse conteúdo para uso imediato em
                respostas futuras citando a fonte.
              </p>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setKbDialogOpen(false)}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white text-xs">
                {editingKbItem ? 'Atualizar Artigo' : 'Salvar e Incorporar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      </ErrorBoundary>

      {/* DIÁLOGO: NOVA / EDITAR FONTE DE APRENDIZADO (PLATAFORMA / CURSO) */}
      <ErrorBoundary
        inline
        fallbackTitle="Erro no formulário de fontes"
        fallbackMessage="Ocorreu um erro no diálogo de cadastro de fontes."
        onReset={() => setSourceDialogOpen(false)}
      >
        <Dialog open={sourceDialogOpen} onOpenChange={setSourceDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingSource ? 'Editar Fonte de Aprendizado' : 'Nova Fonte de Aprendizado'}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveSource} className="space-y-3 pt-2">
            <div>
              <Label className="text-xs font-semibold">Nome da Plataforma / Curso / Site</Label>
              <Input
                required
                value={sourceForm.title}
                onChange={(e) => setSourceForm({ ...sourceForm, title: e.target.value })}
                placeholder="Ex.: Portal Simples Nacional - Cursos e Manuais"
                className="mt-1 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold">Tipo</Label>
                <Select
                  value={sourceForm.type}
                  onValueChange={(val: any) => setSourceForm({ ...sourceForm, type: val })}
                >
                  <SelectTrigger className="mt-1 text-xs">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="site">Site Governamental / Notícias</SelectItem>
                    <SelectItem value="curso">Curso / Apostila Online</SelectItem>
                    <SelectItem value="plataforma">Plataforma EAD / Treinamento</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-semibold">Status</Label>
                <div className="flex items-center gap-2 mt-2">
                  <input
                    type="checkbox"
                    id="is_active_checkbox"
                    checked={sourceForm.is_active}
                    onChange={(e) => setSourceForm({ ...sourceForm, is_active: e.target.checked })}
                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 h-4 w-4"
                  />
                  <Label htmlFor="is_active_checkbox" className="text-xs cursor-pointer">
                    Ativa para sincronização
                  </Label>
                </div>
              </div>
            </div>

            <div>
              <Label className="text-xs font-semibold">Link / URL da Fonte</Label>
              <Input
                required
                value={sourceForm.url}
                onChange={(e) => setSourceForm({ ...sourceForm, url: e.target.value })}
                placeholder="https://exemplo.com.br/cursos"
                className="mt-1 text-xs"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold">
                Usuário / Chave de Acesso (Opcional - Token / API Key)
              </Label>
              <Input
                type="password"
                value={sourceForm.access_key}
                onChange={(e) => setSourceForm({ ...sourceForm, access_key: e.target.value })}
                placeholder="Ex.: Bearer token ou chave fornecida pelo gestor"
                className="mt-1 text-xs"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Nota: Plataformas fechadas com login gráfico ou captcha podem impedir a
                sincronização automática.
              </p>
            </div>

            <div>
              <Label className="text-xs font-semibold">Descrição do Conteúdo de Aprendizado</Label>
              <Textarea
                rows={3}
                value={sourceForm.description}
                onChange={(e) => setSourceForm({ ...sourceForm, description: e.target.value })}
                placeholder="Descreva quais assuntos ou especializações o Ô Vila! aprenderá nesta fonte..."
                className="mt-1 text-xs"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSourceDialogOpen(false)}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white text-xs">
                {editingSource ? 'Salvar Alterações' : 'Cadastrar Fonte'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      </ErrorBoundary>

      {/* DIÁLOGO: ENSINAR O AGENTE DIRETAMENTE NA CONVERSA */}
      <ErrorBoundary
        inline
        fallbackTitle="Erro no diálogo de ensino"
        fallbackMessage="Ocorreu um erro no diálogo de ensinamento do assistente."
        onReset={() => setTeachDialogOpen(false)}
      >
        <Dialog open={teachDialogOpen} onOpenChange={setTeachDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <GraduationCap className="w-5 h-5 text-teal-600" />
              Ensinar o Ô Vila! na Conversa
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleQuickTeach} className="space-y-4 pt-2">
            <p className="text-xs text-slate-600">
              Digite a instrução que você quer que o agente memorize. O sistema registrará na Base
              de Conhecimento e o Ô Vila! confirmará na conversa.
            </p>

            <div>
              <Label className="text-xs font-semibold">O que o Ô Vila! deve aprender?</Label>
              <Textarea
                required
                rows={4}
                value={teachPrompt}
                onChange={(e) => setTeachPrompt(e.target.value)}
                placeholder="Ex.: Nosso honorário padrão para abertura de empresa de transporte é R$ 850,00 e o prazo médio na Junta Comercial é de 3 dias úteis."
                className="mt-1 text-xs"
              />
            </div>

            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-[11px] text-slate-500 space-y-1">
              <p className="font-semibold text-slate-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
                Como funciona o comando de aprendizado:
              </p>
              <p>
                Você também pode digitar diretamente no chat a qualquer momento:{' '}
                <code className="text-teal-700 font-medium">aprenda: [sua instrução]</code> ou{' '}
                <code className="text-teal-700 font-medium">
                  gravar conhecimento: [sua instrução]
                </code>
                .
              </p>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setTeachDialogOpen(false)}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 text-white text-xs">
                Enviar Ensinamento
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      </ErrorBoundary>
    </div>
  )
}
